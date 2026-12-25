# METADATA
# title: Port published on every interface
# description: A port published without a host IP, or on 0.0.0.0 or ::, is reachable from every network the host is connected to.
# custom:
#   id: NESTWIKI-COMPOSE-005
#   severity: MEDIUM
#   recommended_action: Bind the port to a host IP, for example ${BIND_ADDRESS:-127.0.0.1}.
#   input:
#     selector:
#       - type: yaml
package nestwiki.compose.published_ports

import rego.v1

import data.lib.compose

deny contains msg if {
	some name, service in compose.services
	some port in service.ports
	is_port(port)
	not bound_to_one_address(port)
	msg := sprintf("Service '%s' publishes port %v on every interface", [name, label(port)])
}

is_port(port) if compose.text(port)

is_port(port) if is_object(port)

bound_to_one_address(port) if {
	address := trim(host_ip(port), "[]")
	not address in {"", "0.0.0.0", "::"}
}

host_ip(port) := compose.resolve(port.host_ip)

host_ip(port) := concat(":", array.slice(parts, 0, count(parts) - 2)) if {
	mapping := split(compose.resolve(port), "/")[0]
	parts := split(mapping, ":")
	count(parts) > 2
}

label(port) := compose.text(port)

label(port) := object.get(port, "target", "?") if is_object(port)
