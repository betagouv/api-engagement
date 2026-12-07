import { Badge, Box, Button, Flex, Modal, SingleSelect, SingleSelectOption, Status, Typography } from "@strapi/design-system";
import { ClockCounterClockwise } from "@strapi/icons";
import { useFetchClient, useNotification } from "@strapi/strapi/admin";
import { useCallback, useEffect, useState } from "react";

const HISTORY_UIDS = ["api::page.page", "api::article.article", "api::dispositif.dispositif"];
const VERSION_UID = "api::page-version.page-version";

type Version = { documentId: string; action: string; author: string | null; createdAt: string; snapshot: Record<string, unknown> };

const monthLabel = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const dateLabel = (iso: string) => {
  const date = new Date(iso);
  return `${date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} à ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
};
// Couleur stable par auteur.
const authorColor = (author: string | null) => {
  const hash = [...(author ?? "?")].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) % 360, 7);
  return `hsl(${hash} 55% 45%)`;
};

const Row = ({ version, current, restoring, onRestore }: { version: Version; current: boolean; restoring: boolean; onRestore: (version: Version) => void }) => {
  const published = version.action === "publish";
  return (
    <Flex justifyContent="space-between" alignItems="center" gap={3} padding={3} hasRadius background={current ? "primary100" : undefined}>
      <Box>
        <Flex gap={2} alignItems="center">
          <Typography fontWeight="bold" tag="p">
            {dateLabel(version.createdAt)}
          </Typography>
          <Status variant={published ? "success" : "secondary"} size="S">
            <Typography tag="span" fontWeight="bold">
              {published ? "Publiée" : "Brouillon"}
            </Typography>
          </Status>
          {current && <Badge active>Version actuelle</Badge>}
        </Flex>
        <Flex gap={2} alignItems="center">
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: authorColor(version.author) }} />
          <Typography variant="pi" tag="span">
            {version.author ?? "Auteur inconnu"}
          </Typography>
        </Flex>
      </Box>
      {!current && (
        <Button variant="tertiary" size="S" loading={restoring} onClick={() => onRestore(version)}>
          Restaurer
        </Button>
      )}
    </Flex>
  );
};

const History = ({ model, documentId }: { model: string; documentId: string }) => {
  const { get, put } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [onlyPublished, setOnlyPublished] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);

  const load = useCallback(async () => {
    const query = `filters[pageDocumentId][$eq]=${documentId}&sort=createdAt:desc&page=1&pageSize=50`;
    const { data } = await get<{ results: Version[] }>(`/content-manager/collection-types/${VERSION_UID}?${query}`);
    setVersions(data.results);
  }, [get, documentId]);

  useEffect(() => {
    load().catch(() => setVersions([]));
  }, [load]);

  const restore = async (version: Version) => {
    if (!window.confirm("Restaurer cette version ? Le brouillon actuel sera remplacé (il reste dans l'historique).")) {
      return;
    }
    setRestoring(version.documentId);
    try {
      await put(`/content-manager/collection-types/${model}/${documentId}`, version.snapshot);
      window.location.reload();
    } catch {
      toggleNotification({ type: "danger", message: "La restauration a échoué." });
      setRestoring(null);
    }
  };

  if (versions === null) {
    return <Typography variant="pi">Chargement…</Typography>;
  }
  if (versions.length === 0) {
    return <Typography variant="pi">Aucune version enregistrée.</Typography>;
  }

  const currentId = versions[0].documentId;
  const shown = onlyPublished ? versions.filter((version) => version.action === "publish") : versions;
  let month = "";
  return (
    <Flex direction="column" alignItems="stretch" gap={3}>
      <SingleSelect aria-label="Filtrer les versions" value={onlyPublished ? "publish" : "all"} onChange={(value: string | number) => setOnlyPublished(value === "publish")}>
        <SingleSelectOption value="all">Toutes les versions</SingleSelectOption>
        <SingleSelectOption value="publish">Versions publiées</SingleSelectOption>
      </SingleSelect>
      <Flex direction="column" alignItems="stretch" gap={1} style={{ maxHeight: "60vh", overflowY: "auto" }}>
        {shown.length === 0 && <Typography variant="pi">Aucune version publiée.</Typography>}
        {shown.map((version) => {
          const label = monthLabel(version.createdAt);
          const showMonth = label !== month;
          month = label;
          return (
            <Box key={version.documentId}>
              {showMonth && (
                <Typography variant="sigma" textColor="neutral600" tag="p" paddingTop={3} paddingBottom={1}>
                  {label}
                </Typography>
              )}
              <Row version={version} current={version.documentId === currentId} restoring={restoring === version.documentId} onRestore={restore} />
            </Box>
          );
        })}
      </Flex>
    </Flex>
  );
};

// Panneau latéral de la page : un bouton « Historique » ouvre la liste des versions dans une modale (sans toucher au formulaire ni au block builder).
export const PageHistoryPanel = ({ model, documentId }: { model: string; documentId?: string }) => {
  if (!HISTORY_UIDS.includes(model) || !documentId) {
    return null;
  }
  return {
    title: "Historique",
    content: (
      <Modal.Root>
        <Modal.Trigger>
          <Button variant="secondary" startIcon={<ClockCounterClockwise />} fullWidth>
            Voir les versions
          </Button>
        </Modal.Trigger>
        <Modal.Content>
          <Modal.Header>
            <Modal.Title>Historique des versions</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <History model={model} documentId={documentId} />
          </Modal.Body>
        </Modal.Content>
      </Modal.Root>
    ),
  };
};
