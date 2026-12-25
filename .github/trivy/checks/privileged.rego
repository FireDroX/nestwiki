# METADATA
# title: Privileged container
# description: A privileged container gets every capability and access to the host devices, so compromising it compromises the host.
# custom:
#   id: NESTWIKI-COMPOSE-001
#   severity: HIGH
#   recommended_action: Remove privileged and grant only the capabilities or devices the service needs.
#   input:
#     selector:
#       - type: yaml
package nestwiki.compose.privileged

import rego.v1

import data.lib.compose

deny contains msg if {
	some name, service in compose.services
	lower(compose.resolve(service.privileged)) in {"true", "y", "yes", "on"}
	msg := sprintf("Service '%s' runs privileged", [name])
}
