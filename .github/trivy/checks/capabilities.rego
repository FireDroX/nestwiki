# METADATA
# title: Dangerous capability added to a container
# description: ALL and SYS_ADMIN give a container enough privileges to take over the host.
# custom:
#   id: NESTWIKI-COMPOSE-004
#   severity: HIGH
#   recommended_action: Remove ALL and SYS_ADMIN from cap_add and add only the capabilities the service needs.
#   input:
#     selector:
#       - type: yaml
package nestwiki.compose.capabilities

import rego.v1

import data.lib.compose

deny contains msg if {
	some name, service in compose.services
	some entry in service.cap_add
	capability := trim_prefix(upper(compose.resolve(entry)), "CAP_")
	capability in {"ALL", "SYS_ADMIN"}
	msg := sprintf("Service '%s' adds the %s capability", [name, capability])
}
