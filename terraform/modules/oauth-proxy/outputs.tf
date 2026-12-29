output "container_id" {
  value       = scaleway_container.oauth_proxy.id
  description = "Identifiant du conteneur auquel rattacher le domaine public."
}

output "domain_name" {
  value       = scaleway_container.oauth_proxy.domain_name
  description = "Domaine natif Scaleway du proxy, cible du CNAME."
}
