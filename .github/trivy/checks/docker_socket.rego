# METADATA
# title: Docker socket mounted in a container
# description: Access to the Docker socket, directly or through a parent folder such as /var/run or /, is equivalent to root access on the host.
# custom:
#   id: NESTWIKI-COMPOSE-002
#   severity: HIGH
#   recommended_action: Remove the volume, or mount only the folder the service needs.
#   input:
#     selector:
#       - type: yaml
package nestwiki.compose.docker_socket

import rego.v1

import data.lib.compose

deny contains msg if {
	some name, service in compose.services
	some volume in service.volumes
	exposes_socket(volume)
	msg := sprintf("Service '%s' mounts the Docker socket", [name])
}

exposes_socket(volume) if contains(source(volume), "docker.sock")

exposes_socket(volume) if trim_right(source(volume), "/") in {"/var/run", "/run", "/var"}

exposes_socket(volume) if regex.match(`^/+$`, source(volume))

exposes_socket(volume) if {
	source(volume) == ""
	contains(target(volume), "docker.sock")
}

source(volume) := short_syntax(volume)[0]

source(volume) := compose.resolve(volume.source)

target(volume) := short_syntax(volume)[1]

target(volume) := compose.resolve(volume.target)

short_syntax(volume) := parts if {
	parts := split(compose.resolve(volume), ":")
	count(parts) > 1
}
