variable "name" {
  type        = string
  description = "Nom du conteneur et du secret JSON correspondant dans Scaleway Secret Manager."
}

variable "project_id" {
  type        = string
  description = "Projet Scaleway qui contient le secret oauth-proxy."
}

variable "namespace_id" {
  type        = string
  description = "Namespace Scaleway Serverless Containers du proxy."
}

variable "hostname" {
  type        = string
  description = "Nom de domaine public du proxy, sans schéma ni chemin."

  validation {
    condition     = can(regex("^[A-Za-z0-9][A-Za-z0-9.-]+$", var.hostname))
    error_message = "Indiquer le nom de domaine public du proxy, sans schéma ni chemin."
  }
}

variable "upstream_url" {
  type        = string
  description = "URL HTTPS du service protégé."

  validation {
    condition     = can(regex("^https://[^/\\s]+", var.upstream_url))
    error_message = "Le proxy exige une URL HTTPS pour le service protégé."
  }
}

variable "upstream_auth_token" {
  type        = string
  sensitive   = true
  default     = null
  description = "Jeton IAM Scaleway ajouté dans X-Auth-Token si le service protégé en exige un."
}

variable "oidc_provider" {
  type = object({
    name       = string
    issuer_url = string
  })
  description = "Nom affiché et issuer HTTPS du fournisseur d’identité OIDC."

  validation {
    condition     = can(regex("^https://[^/\\s]+", var.oidc_provider.issuer_url))
    error_message = "Le fournisseur OIDC exige un issuer HTTPS."
  }
}

variable "min_scale" {
  type        = number
  default     = 1
  description = "Nombre minimal d’instances du proxy."
}

variable "max_scale" {
  type        = number
  default     = 1
  description = "Nombre maximal d’instances du proxy."
}
