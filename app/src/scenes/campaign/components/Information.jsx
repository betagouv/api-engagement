import { BiSolidInfoSquare } from "react-icons/bi";
import { RiErrorWarningFill } from "react-icons/ri";

import Combobox from "@/components/combobox";
import RadioInput from "@/components/form/RadioInput";
import WarningAlert from "@/components/WarningAlert";
import api from "@/services/api";
import { captureError } from "@/services/error";
import { withLegacyPublishers } from "@/utils/publisher";
import { slugify } from "@/utils/string";
import { useEffect, useState } from "react";

const buildDefaultUtm = (name) => [
  { key: "utm_source", value: "api_engagement" },
  { key: "utm_medium", value: "campaign" },
  { key: "utm_campaign", value: slugify(name) },
];

const removeQueryString = (url) => (url || "").split("?")[0];

const Information = ({ values, onChange, errors, onErrorChange }) => {
  const [publishers, setPulishers] = useState([]);
  // null tant que l'utilisateur n'a pas choisi : le mode est alors déduit de l'URL (voir urlMode plus bas).
  const [selectedUrlMode, setSelectedUrlMode] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await api.post("/publisher/search", { role: "annonceur" });
        if (!res.ok) throw res;
        setPulishers(
          withLegacyPublishers(res.data)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((p) => ({ ...p, label: p.name })),
        );
      } catch (error) {
        captureError(error);
      }
    };
    fetchData();
  }, []);

  const handleChange = (key, value) => {
    if (key === "url") {
      const url = value;
      let trackers = url.includes("?")
        ? url
            .split("?")[1]
            .split("&")
            .map((t) => {
              const idx = t.indexOf("=");
              return idx === -1 ? { key: t, value: "" } : { key: t.slice(0, idx), value: t.slice(idx + 1) };
            })
        : [];
      if (trackers.length === 0) {
        trackers = buildDefaultUtm(values.name);
      }
      onChange((prev) => ({ ...prev, url, trackers }));
      onErrorChange((prev) => ({ ...prev, url: "" }));
    } else if (key === "toPublisherId") {
      // L'URL d'une démarche n'a de sens que pour son partenaire : on la vide si on change de partenaire.
      if (selectedDemarche) {
        onChange((prev) => ({ ...prev, toPublisherId: value, url: "", trackers: [] }));
      } else {
        onChange((prev) => ({ ...prev, toPublisherId: value }));
      }
      onErrorChange((prev) => ({ ...prev, toPublisherId: "" }));
      setSelectedUrlMode(null);
    } else {
      onChange((prev) => ({ ...prev, [key]: value }));
      onErrorChange((prev) => ({ ...prev, [key]: "" }));
    }
  };

  const handleUrlModeChange = (mode) => {
    setSelectedUrlMode(mode);
    if (mode === "demarche" && !selectedDemarche) {
      onChange((prev) => ({ ...prev, url: "", trackers: [] }));
    }
  };

  const handleDemarcheChange = (demarcheId) => {
    const demarche = demarches.find((item) => item.id === demarcheId);
    if (!demarche) {
      return;
    }
    handleChange("url", demarche.url);
  };

  const toPublisher = publishers.find((publisher) => publisher.id === values.toPublisherId);
  const demarches = (toPublisher?.demarcheSimplifiees || []).filter((demarche) => demarche.url);
  const selectedDemarche = demarches.find((demarche) => removeQueryString(demarche.url) === removeQueryString(values.url));
  const defaultUrlMode = selectedDemarche || !values.url ? "demarche" : "url";
  const urlMode = demarches.length ? (selectedUrlMode ?? defaultUrlMode) : "url";

  return (
    <>
      <div className="flex flex-col gap-8 sm:flex-row">
        <div className="flex flex-1 flex-col gap-2">
          <label className="text-sm" htmlFor="name">
            Nom de la campagne<span className="text-error ml-1">*</span>
          </label>
          <input
            id="name"
            className={`input mb-2 ${errors.name ? "border-b-error" : "border-b-black"}`}
            name="name"
            value={values.name || ""}
            onChange={(e) => handleChange("name", e.target.value)}
            placeholder="Exemple: Communication événement janvier 2024"
          />
          {errors.name && (
            <div className="text-error flex items-center text-sm">
              <RiErrorWarningFill className="mr-2" aria-hidden="true" />
              {errors.name}
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <label className="text-sm" htmlFor="urlSource">
            Où le lien est intégré
          </label>
          <input
            id="urlSource"
            className="input"
            name="urlSource"
            value={values.urlSource || ""}
            onChange={(e) => handleChange("urlSource", e.target.value)}
            placeholder="URL de la page, nom de l’email, de la plaquette, etc."
          />
        </div>
      </div>
      <div className="flex flex-col gap-8 sm:flex-row">
        <div className="flex flex-1 flex-col gap-2">
          <label className="text-sm" htmlFor="type">
            Type de campagne<span className="text-error ml-1">*</span>
          </label>
          <select
            id="type"
            className={`input ${errors.type ? "border-b-error" : "border-b-black"} ${!values.type ? "text-text-mention" : ""}`}
            value={values.type || ""}
            onChange={(e) => handleChange("type", e.target.value)}
          >
            <option value="" disabled>
              Sélectionner un type
            </option>
            <option value="AD_BANNER">Bannière/publicité</option>
            <option value="MAILING">Mailing</option>
            <option value="TILE_BUTTON">Tuile/Bouton</option>
            <option value="OTHER">Autre</option>
          </select>
          {errors.type && (
            <div className="text-error flex items-center text-sm">
              <RiErrorWarningFill className="mr-2" aria-hidden="true" />
              {errors.type}
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <label className="text-sm" htmlFor="to-publisher-id">
            Diffuse les missions de<span className="text-error ml-1">*</span>
          </label>
          <Combobox
            id="to-publisher-id"
            options={publishers.map((e) => ({ value: e.id, label: e.name }))}
            placeholder="Sélectionner un annonceur"
            value={values.toPublisherId || ""}
            onSelect={(e) => (e ? handleChange("toPublisherId", e.value) : null)}
          />
          {errors.toPublisherId && (
            <div className="text-error flex items-center text-sm">
              <RiErrorWarningFill className="mr-2" aria-hidden="true" />
              {errors.toPublisherId}
            </div>
          )}
        </div>
      </div>

      {demarches.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm">Destination de la campagne</legend>
          <RadioInput
            id="url-mode-demarche"
            name="url-mode"
            value="demarche"
            label="Une Démarche Numérique du partenaire"
            checked={urlMode === "demarche"}
            onChange={() => handleUrlModeChange("demarche")}
          />
          <RadioInput id="url-mode-url" name="url-mode" value="url" label="Une autre URL" checked={urlMode === "url"} onChange={() => handleUrlModeChange("url")} />
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        {urlMode === "demarche" ? (
          <>
            <label className="text-sm" htmlFor="demarche">
              Démarche Numérique<span className="text-error ml-1">*</span>
            </label>
            <select
              id="demarche"
              className={`input mb-2 ${errors.url ? "border-b-error" : "border-b-black"} ${!selectedDemarche ? "text-text-mention" : ""}`}
              value={selectedDemarche?.id || ""}
              onChange={(e) => handleDemarcheChange(e.target.value)}
            >
              <option value="" disabled>
                Sélectionner une démarche
              </option>
              {demarches.map((demarche) => (
                <option key={demarche.id} value={demarche.id}>
                  {demarche.name || "Démarche sans nom"} (n° {demarche.number})
                </option>
              ))}
            </select>
            {selectedDemarche && <p className="text-text-mention text-xs break-all">{selectedDemarche.url}</p>}
            {selectedDemarche && !selectedDemarche.annotationKey && (
              <WarningAlert>
                <p className="text-sm">
                  Cette démarche n'a pas d'annotation « Identifiant de la redirection » : les candidatures ne pourront pas être rattachées à cette campagne.
                </p>
              </WarningAlert>
            )}
          </>
        ) : (
          <>
            <label className="text-sm" htmlFor="url">
              URL de destination de la campagne<span className="text-error ml-1">*</span>
            </label>
            <input
              id="url"
              className={`input mb-2 ${errors.url ? "border-b-error" : "border-b-black"}`}
              name="url"
              value={values.url || ""}
              onChange={(e) => handleChange("url", e.target.value)}
              placeholder="Exemple : https://votresiteweb.com/lien-de-candidature"
            />
          </>
        )}
        {errors.url && (
          <div className="text-error flex items-center text-sm">
            <RiErrorWarningFill className="mr-2" aria-hidden="true" />
            {errors.url}
          </div>
        )}
        <span className="text-info mt-2 flex items-center text-xs">
          <BiSolidInfoSquare className="mr-2 text-sm" aria-hidden="true" />
          <p>Lien de la page à laquelle les utilisateurs accèderont</p>
        </span>
      </div>
    </>
  );
};

export default Information;
