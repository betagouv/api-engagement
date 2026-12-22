import { XMLParser } from "fast-xml-parser";

import { captureException } from "@/error";
import { MissionXML } from "@/jobs/import-missions/types";
import type { PublisherRecord } from "@/types/publisher";
import { safeFetch, UnsafeFetchUrlError } from "@/utils/safe-fetch";

export const fetchXML = async (publisher: PublisherRecord, feedPassword?: string | null): Promise<{ ok: boolean; data: string; error?: string; status?: number }> => {
  try {
    if (!publisher.feed) {
      return { ok: false, data: "", error: "No feed", status: 400 };
    }
    const headers = new Headers();

    if (publisher.feedUsername && feedPassword) {
      headers.set("Authorization", `Basic ${Buffer.from(`${publisher.feedUsername}:${feedPassword}`).toString("base64")}`);
    }
    console.log(`[${publisher.name}] Fetching xml from ${publisher.feed}`);
    const response = await safeFetch(publisher.feed.trim(), { headers });

    if (!response.ok) {
      return { ok: false, data: "", error: response.statusText, status: response.status };
    }
    return { ok: true, data: await response.text() };
  } catch (error: any) {
    if (error instanceof UnsafeFetchUrlError) {
      return { ok: false, data: "", error: "Unsafe feed URL", status: 400 };
    }
    if (error.message?.includes("Failed to fetch") || error.message?.includes("fetch failed")) {
      return { ok: false, data: "", error: "Failed to fetch XML", status: 500 };
    }
    captureException(error, { extra: { publisherId: publisher.id, publisherName: publisher.name, feed: publisher.feed } });
    return { ok: false, data: "", error: error.message, status: 500 };
  }
};

const isXml = (xmlString: string): boolean => {
  return xmlString.includes("<?xml");
};

export const parseXML = (xmlString: string): MissionXML[] | string => {
  try {
    if (!isXml(xmlString)) {
      return "Not an XML";
    }
    const parser = new XMLParser();

    const options = {
      attributeNamePrefix: "@_",
      textNodeName: "#text",
      ignoreAttributes: true,
      ignoreNameSpace: false,
      allowBooleanAttributes: false,
      parseNodeValue: true,
      parseAttributeValue: false,
      trimValues: true,
      cdataPositionChar: "\\c",
      parseTrueNumberOnly: false,
      arrayMode: false, //"strict"
      stopNodes: ["parse-me-as-string"],
      isArray: (name: string, jpath: string, isLeafNode: boolean, isAttribute: boolean) => {
        if (jpath === "source.mission.addresses.address") {
          return true;
        }
        return false;
      },
    };

    const res = parser.parse(xmlString, options);

    if (!res.source || !res.source.mission) {
      return "Empty xml";
    }
    if (res.source.mission && !Array.isArray(res.source.mission)) {
      res.source.mission = [res.source.mission];
    }

    // Remove duplicates clientId
    const clientId = new Set();
    const unique = [] as MissionXML[];
    const data = res.source.mission as MissionXML[];

    data.forEach((mission) => {
      if (!clientId.has(mission.clientId)) {
        const addresses = mission.addresses as any;
        if (addresses?.address && Array.isArray(addresses.address)) {
          mission.addresses = addresses.address;
        } else if (addresses?.address) {
          mission.addresses = [addresses.address];
        }
        clientId.add(mission.clientId);
        unique.push(mission);
      }
    });

    return unique;
  } catch (error) {
    captureException(error, { extra: { xml: xmlString?.slice(0, 1000) } });
    return "Error parsing xml";
  }
};
