# METADATA
# title: Host namespace shared with a container
# description: Sharing the network, PID or IPC namespace of the host removes the isolation between the container and the host.
# custom:
#   id: NESTWIKI-COMPOSE-003
#   severity: HIGH
#   recommended_action: Remove network_mode, pid or ipc set to host.
#   input:
#     selector:
#       - type: yaml
package nestwiki.compose.host_namespaces

import rego.v1

import data.lib.compose

deny contains msg if {
	some name, service in compose.services
	some key in ["network_mode", "pid", "ipc"]
	compose.resolve(service[key]) == "host"
	msg := sprintf("Service '%s' sets %s to host", [name, key])
}
