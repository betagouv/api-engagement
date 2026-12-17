import crypto from "crypto";
import { NextFunction, Response, Router } from "express";
import jwt from "jsonwebtoken";
import multer from "multer";
import passport from "passport";
import zod from "zod";

import { APP_URL, ENV, MFA_ENABLED, SECRET } from "@/config";
import { FORBIDDEN, INVALID_BODY, INVALID_PARAMS, INVALID_QUERY, NOT_FOUND, REQUEST_EXPIRED, RESSOURCE_ALREADY_EXIST, SERVICE_UNAVAILABLE, TOO_MANY_ATTEMPTS } from "@/error";
import { loginCsrfProtection } from "@/middlewares/login-csrf";
import { ipRateLimiter } from "@/middlewares/rate-limit";
import { sendTemplate, TEMPLATE_IDS } from "@/services/brevo";
import { loginHistoryService } from "@/services/login-history";
import { MFA_DEVICE_COOKIE_MAX_AGE_MS, MFA_DEVICE_COOKIE_NAME, mfaService } from "@/services/mfa";
import { publisherService } from "@/services/publisher";
import { OBJECT_ACL, putObject } from "@/services/s3";
import { userService } from "@/services/user";
import { UserRequest } from "@/types/passport";
import type { UserUpdatePatch } from "@/types/user";
import { hasLetter, hasNumber, hasSpecialChar } from "@/utils";
import { appendAuditEvent } from "@/utils/audit-log";
import { isUniqueViolation } from "@/utils/prisma";

const FORGET_PASSWORD_EXPIRATION = 1000 * 60 * 60 * 2; // 2 hours
const AUTH_TOKEN_EXPIRATION = 1000 * 60 * 60 * 24 * 7; // 7 day

const upload = multer();

const router = Router();
router.use(ipRateLimiter);

// Mint le token d'accès + enregistre la connexion et renvoie la réponse standard de login.
const issueSession = async (res: Response, userId: string) => {
  const now = new Date();
  const updatedUser = await userService.updateUser(userId, { lastActivityAt: now });
  await loginHistoryService.recordLogin(userId, now);
  const publisher = updatedUser.publishers.length ? await publisherService.findOnePublisherById(updatedUser.publishers[0]) : null;
  const token = jwt.sign({ _id: updatedUser.id }, SECRET, { expiresIn: AUTH_TOKEN_EXPIRATION });
  return res.status(200).send({ ok: true, data: { user: userService.toPublicUser(updatedUser), publisher, token } });
};

router.post("/search", passport.authenticate("admin", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        email: zod.email().optional(),
        publisherId: zod.string().optional(),
        role: zod.enum(["user", "admin"]).optional(),
        search: zod.string().trim().min(1).optional(),
        sort: zod.enum(["name"]).optional(),
        page: zod.number().int().min(1).optional(),
        size: zod.number().int().min(1).max(100).optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const filters = {
      includeDeleted: false,
      email: body.data.email,
      publisherId: body.data.publisherId,
      role: body.data.role,
      search: body.data.search,
    };
    const { page = 1, size } = body.data;

    const [users, total] = await Promise.all([
      userService.findUsers(filters, { sort: body.data.sort, skip: size ? (page - 1) * size : undefined, take: size }),
      userService.countUsers(filters),
    ]);
    return res.status(200).send({ ok: true, data: users.map((user) => userService.toPublicUser(user)), total });
  } catch (error) {
    next(error);
  }
});

router.get("/refresh", passport.authenticate("user", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const query = zod
      .object({
        publisherId: zod.string().optional(),
      })
      .safeParse(req.query);

    if (!query.success) {
      return res.status(400).send({ ok: false, code: INVALID_QUERY, message: query.error });
    }

    const user = await userService.findUserById(req.user.id, { includeDeleted: true });
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: "User not found" });
    }

    const token = jwt.sign({ _id: user.id }, SECRET, {
      expiresIn: AUTH_TOKEN_EXPIRATION,
    });

    if (user.publishers.length === 0) {
      return res.send({ ok: true, data: { token, user: userService.toPublicUser(user), publisher: null } });
    }

    let publisher = null;
    if (query.data.publisherId && (user.publishers.includes(query.data.publisherId) || user.role === "admin")) {
      publisher = await publisherService.findOnePublisherById(query.data.publisherId);
    }
    if (!publisher && user.publishers[0]) {
      publisher = await publisherService.findOnePublisherById(user.publishers[0]);
    }

    return res.send({ ok: true, data: { token, user: userService.toPublicUser(user), publisher } });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", passport.authenticate("user", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const params = zod
      .object({
        id: zod.string(),
      })
      .safeParse(req.params);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }

    if (req.user.role !== "admin" && req.user.id !== params.data.id) {
      return res.status(403).send({ ok: false, code: FORBIDDEN, message: `Not allowed` });
    }

    const data = await userService.findUserById(params.data.id, { includeDeleted: true });
    return res.status(200).send({ ok: true, data: data ? userService.toPublicUser(data) : null });
  } catch (error) {
    next(error);
  }
});

router.get("/loginas/:id", passport.authenticate("admin", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const params = zod
      .object({
        id: zod.string(),
      })
      .safeParse(req.params);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }

    const user = await userService.findUserById(params.data.id, { includeDeleted: true });
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }

    const publisher = user.publishers[0] ? await publisherService.findOnePublisherById(user.publishers[0]) : null;
    if (!publisher) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `Publisher not found` });
    }

    const token = jwt.sign({ _id: user.id }, SECRET, {
      expiresIn: AUTH_TOKEN_EXPIRATION,
    });
    appendAuditEvent(req, {
      action: "user.login_as",
      outcome: "success",
      target: { type: "user", id: user.id },
      metadata: {
        publisherId: publisher.id,
      },
    });
    return res.status(200).send({ ok: true, data: { user: userService.toPublicUser(user), publisher, token } });
  } catch (error) {
    next(error);
  }
});

router.post("/invite", passport.authenticate("admin", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        firstname: zod.string(),
        lastname: zod.string().optional(),
        email: zod.email(),
        publishers: zod.array(zod.string()).min(1),
        role: zod.enum(["admin", "user"]).default("user"),
      })
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const email = body.data.email.toLowerCase().trim();
    const exists = await userService.findUserByEmail(email);
    if (exists) {
      return res.status(409).send({ ok: false, code: RESSOURCE_ALREADY_EXIST, message: `User already exists` });
    }

    const invitationToken = crypto.randomBytes(20).toString("hex");
    const invitationExpiresAt = new Date(Date.now() + 1000 * 60 * 60 * 72);
    const user = await userService.createUser({
      email,
      firstname: body.data.firstname,
      lastname: body.data.lastname ?? null,
      publishers: body.data.publishers,
      role: body.data.role,
      invitationToken,
      invitationExpiresAt,
    });

    await sendTemplate(TEMPLATE_IDS.INVITATION, {
      emailTo: [user.email],
      params: {
        link: `${APP_URL}/signup?token=${user.invitationToken}`,
        title: ENV === "sandbox" ? "Invitation à Bac à Sable - API Engagement" : "Invitation à l'API Engagement",
      },
    });

    return res.status(200).send({ ok: true, data: userService.toPublicUser(user) });
  } catch (error) {
    next(error);
  }
});

router.post("/verify-token", async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        token: zod.string(),
      })
      .required()
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const user = await userService.findUserByInvitationToken(body.data.token);
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }
    if (!user.invitationExpiresAt || user.invitationExpiresAt < new Date()) {
      return res.status(403).send({ ok: false, code: REQUEST_EXPIRED, message: `Token expired` });
    }

    return res.status(200).send({ ok: true, data: userService.toPublicUser(user) });
  } catch (error) {
    next(error);
  }
});

router.post("/verify-reset-password-token", async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        token: zod.string(),
      })
      .required()
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const user = await userService.findUserByForgotPasswordToken(body.data.token);
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }

    if (!user.forgotPasswordExpiresAt || user.forgotPasswordExpiresAt < new Date()) {
      return res.status(403).send({ ok: false, code: REQUEST_EXPIRED, message: `Token expired` });
    }

    return res.status(200).send({ ok: true, data: userService.toPublicUser(user) });
  } catch (error) {
    next(error);
  }
});

router.post("/signup", async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        token: zod.string().min(1),
        firstname: zod.string(),
        lastname: zod.string(),
        password: zod.string(),
      })
      .required()
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    if (body.data.password.length < 12 || !hasLetter(body.data.password) || !hasNumber(body.data.password) || !hasSpecialChar(body.data.password)) {
      return res.status(400).send({ ok: false, code: "INVALID_PASSWORD" });
    }

    const user = await userService.findUserByInvitationToken(body.data.token);
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }
    if (!user.invitationExpiresAt || user.invitationExpiresAt < new Date()) {
      return res.status(403).send({ ok: false, code: REQUEST_EXPIRED, message: `Token expired` });
    }

    await userService.updateUser(user.id, {
      firstname: body.data.firstname,
      lastname: body.data.lastname,
      password: body.data.password,
      invitationToken: null,
      invitationExpiresAt: null,
      invitationCompletedAt: new Date(),
    });

    return res.status(200).send({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.post("/login", loginCsrfProtection, async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        email: zod.email(),
        password: zod.string(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return res.status(404).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const start = Date.now();
    const email = body.data.email.toLowerCase().trim();
    const user = await userService.findUserByEmail(email);

    const match = user ? await userService.comparePassword(user, body.data.password) : false;
    const delay = 1000 - (Date.now() - start);

    setTimeout(
      async () => {
        try {
          if (!user || !match) {
            return res.status(404).send({ ok: false, code: NOT_FOUND, message: `Incorrect email or password` });
          }

          // Pas de MFA (dev/sandbox) ou appareil de confiance : on ouvre directement la session.
          if (!MFA_ENABLED || mfaService.isTrustedDevice(req.cookies?.[MFA_DEVICE_COOKIE_NAME], user.id)) {
            return issueSession(res, user.id);
          }

          // Challenge MFA : envoi d'un code OTP par email, aucun token d'accès à ce stade.
          const challenge = await mfaService.createChallenge(user);
          if (!challenge.ok) {
            if (challenge.reason === "throttled") {
              return res.status(429).send({ ok: false, code: TOO_MANY_ATTEMPTS, message: "Too many attempts, please try again later" });
            }
            return res.status(503).send({ ok: false, code: SERVICE_UNAVAILABLE, message: "Unable to send the verification code, please try again later" });
          }
          return res.status(200).send({ ok: true, data: { mfaRequired: true, mfaToken: challenge.token } });
        } catch (error) {
          next(error);
        }
      },
      delay > 0 ? delay : 0
    );
  } catch (error) {
    next(error);
  }
});

const getMfaToken = (req: UserRequest): string | null => {
  const header = req.headers.authorization;
  return header?.startsWith("jwt ") ? header.slice(4) : null;
};

router.post("/login/mfa", loginCsrfProtection, async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        code: zod.string(),
        rememberDevice: zod.boolean().optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return res.status(404).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const mfaToken = getMfaToken(req);
    if (!mfaToken) {
      return res.status(401).send({ ok: false, code: REQUEST_EXPIRED, message: "MFA session expired" });
    }

    const verification = await mfaService.verifyAndConsumeChallenge(mfaToken, body.data.code.trim());
    if (!verification.ok) {
      if (verification.reason === "too-many-attempts") {
        return res.status(429).send({ ok: false, code: TOO_MANY_ATTEMPTS, message: "Too many attempts, please sign in again" });
      }
      if (verification.reason === "invalid-token") {
        return res.status(401).send({ ok: false, code: REQUEST_EXPIRED, message: "MFA session expired" });
      }
      return res.status(401).send({ ok: false, code: NOT_FOUND, message: "Invalid or expired code" });
    }

    if (body.data.rememberDevice) {
      const deviceToken = mfaService.createTrustedDeviceToken(verification.user.id);
      res.cookie(MFA_DEVICE_COOKIE_NAME, deviceToken, {
        httpOnly: true,
        secure: ENV !== "development",
        sameSite: "none",
        maxAge: MFA_DEVICE_COOKIE_MAX_AGE_MS,
      });
    }

    return issueSession(res, verification.user.id);
  } catch (error) {
    next(error);
  }
});

router.post("/login/mfa/resend", loginCsrfProtection, async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const mfaToken = getMfaToken(req);
    if (!mfaToken) {
      return res.status(401).send({ ok: false, code: REQUEST_EXPIRED, message: "MFA session expired" });
    }

    const result = await mfaService.resendChallenge(mfaToken);
    if (!result.ok) {
      if (result.reason === "cooldown" || result.reason === "too-many-attempts") {
        return res.status(429).send({ ok: false, code: TOO_MANY_ATTEMPTS, message: "Please wait before requesting a new code" });
      }
      if (result.reason === "send-failed") {
        return res.status(503).send({ ok: false, code: SERVICE_UNAVAILABLE, message: "Unable to send the verification code, please try again later" });
      }
      return res.status(401).send({ ok: false, code: REQUEST_EXPIRED, message: "MFA session expired" });
    }
    return res.status(200).send({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.post("/forgot-password", async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        email: zod.email(),
      })
      .required()
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const email = body.data.email.toLowerCase().trim();
    const user = await userService.findUserByEmail(email);

    if (user) {
      const token = crypto.randomBytes(20).toString("hex");
      await userService.updateUser(user.id, {
        forgotPasswordToken: token,
        forgotPasswordExpiresAt: new Date(Date.now() + FORGET_PASSWORD_EXPIRATION),
      });

      await sendTemplate(TEMPLATE_IDS.FORGOT_PASSWORD, {
        emailTo: [body.data.email],
        params: { link: `${APP_URL}/reset-password?token=${token}` },
      });
    }
    res.status(200).send({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.put("/", passport.authenticate("user", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        firstname: zod.string(),
        lastname: zod.string().optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const updated = await userService.updateUser(req.user.id, {
      firstname: body.data.firstname,
      lastname: body.data.lastname ?? null,
    });

    res.status(200).send({ ok: true, data: userService.toPublicUser(updated) });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/image", passport.authenticate("user", { session: false }), upload.any(), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const params = zod.object({ id: zod.string() }).safeParse(req.params);
    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }
    if (req.user.role !== "admin" && req.user.id !== params.data.id) {
      return res.status(403).send({ ok: false, code: FORBIDDEN, message: `Not allowed` });
    }
    const file = (req.files as Express.Multer.File[] | undefined)?.[0];
    if (!file || !file.mimetype.startsWith("image/")) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: "An image file is required" });
    }
    const response = await putObject(`users/${params.data.id}/${file.originalname}`, file.buffer, { ACL: OBJECT_ACL.PUBLIC_READ });
    const updated = await userService.updateUser(params.data.id, { photo: response.Location });
    return res.status(200).send({ ok: true, data: userService.toPublicUser(updated) });
  } catch (error) {
    next(error);
  }
});

router.put("/change-password", passport.authenticate("user", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        oldPassword: zod.string(),
        newPassword: zod.string(),
      })
      .required()
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    if (body.data.newPassword.length < 12 || !hasLetter(body.data.newPassword) || !hasNumber(body.data.newPassword) || !hasSpecialChar(body.data.newPassword)) {
      return res.status(400).send({ ok: false, code: "INVALID_PASSWORD" });
    }

    const match = await userService.comparePassword(req.user, body.data.oldPassword);
    if (!match) {
      return res.status(400).send({ ok: false, code: INVALID_QUERY, message: `Old password is not correct` });
    }

    await userService.updateUser(req.user.id, { password: body.data.newPassword });

    res.status(200).send({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.put("/reset-password", async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const body = zod
      .object({
        token: zod.string(),
        password: zod.string(),
      })
      .required()
      .safeParse(req.body);

    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const user = await userService.findUserByForgotPasswordToken(body.data.token);
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }

    if (!user.forgotPasswordExpiresAt || user.forgotPasswordExpiresAt < new Date()) {
      return res.status(403).send({ ok: false, code: REQUEST_EXPIRED, message: `Token expired` });
    }

    if (body.data.password.length < 12 || !hasLetter(body.data.password) || !hasNumber(body.data.password) || !hasSpecialChar(body.data.password)) {
      return res.status(400).send({ ok: false, code: "INVALID_PASSWORD" });
    }

    await userService.updateUser(user.id, {
      password: body.data.password,
      forgotPasswordToken: null,
      forgotPasswordExpiresAt: null,
    });

    res.status(200).send({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/reset-password", passport.authenticate("admin", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const params = zod
      .object({
        id: zod.string(),
      })
      .safeParse(req.params);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }

    const user = await userService.findUserById(params.data.id, { includeDeleted: true });
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }
    const password = Math.random().toString(36).slice(-8);
    await userService.updateUser(user.id, { password });

    return res.status(200).send({ ok: true, data: password });
  } catch (error) {
    next(error);
  }
});

router.put("/:id/invite-again", passport.authenticate("admin", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const params = zod
      .object({
        id: zod.string(),
      })
      .safeParse(req.params);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }

    const user = await userService.findUserById(params.data.id, { includeDeleted: true });
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }

    const invitationToken = crypto.randomBytes(20).toString("hex");
    await userService.updateUser(user.id, {
      password: null,
      invitationToken,
      invitationExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 72),
      invitationCompletedAt: null,
    });

    await sendTemplate(TEMPLATE_IDS.INVITATION, {
      emailTo: [user.email],
      params: {
        link: `${APP_URL}/signup?token=${invitationToken}`,
        title: ENV === "sandbox" ? "Invitation à Bac à Sable - API Engagement" : "Invitation à l'API Engagement",
      },
    });

    return res.status(200).send({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.put("/:id", passport.authenticate("admin", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const params = zod
      .object({
        id: zod.string(),
      })
      .safeParse(req.params);

    const body = zod
      .object({
        firstname: zod.string().optional(),
        lastname: zod.string().nullable().optional(),
        email: zod.email().optional(),
        publishers: zod.array(zod.string()).min(1).optional(),
        role: zod.enum(["admin", "user"]).optional(),
        slackUserId: zod
          .string()
          .regex(/^[UW][A-Z0-9]{2,}$/)
          .nullable()
          .optional(),
      })
      .safeParse(req.body);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }
    if (!body.success) {
      return res.status(400).send({ ok: false, code: INVALID_BODY, message: body.error });
    }

    const user = await userService.findUserById(params.data.id, { includeDeleted: true });
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }

    const patch: UserUpdatePatch = {};
    if (typeof body.data.lastname !== "undefined") {
      patch.lastname = body.data.lastname ?? null;
    }
    if (body.data.firstname) {
      patch.firstname = body.data.firstname;
    }
    if (body.data.email) {
      patch.email = body.data.email.toLowerCase().trim();
    }
    if (body.data.publishers) {
      patch.publishers = body.data.publishers;
    }
    if (body.data.role) {
      patch.role = body.data.role;
    }
    if (typeof body.data.slackUserId !== "undefined") {
      patch.slackUserId = body.data.slackUserId;
    }

    let updated = user;
    try {
      if (Object.keys(patch).length) {
        updated = await userService.updateUser(user.id, patch);
      }
    } catch (error) {
      // Index unique partiel : un ID Slack ne peut être lié qu'à un seul compte actif.
      if (isUniqueViolation(error)) {
        return res.status(409).send({ ok: false, code: RESSOURCE_ALREADY_EXIST, message: "Cet ID Slack ou cet email est déjà utilisé par un autre compte" });
      }
      throw error;
    }

    res.status(200).send({ ok: true, data: userService.toPublicUser(updated) });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", passport.authenticate("admin", { session: false }), async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const params = zod
      .object({
        id: zod.string(),
      })
      .safeParse(req.params);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }

    const user = await userService.findUserById(params.data.id, { includeDeleted: true });
    if (!user) {
      return res.status(404).send({ ok: false, code: NOT_FOUND, message: `User not found` });
    }

    await userService.updateUser(user.id, { deletedAt: new Date() });

    res.status(200).send({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
