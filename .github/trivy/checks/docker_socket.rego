# METADATA
# title: Docker socket mounted in a container
# description: Access to the Docker socket is equivalent to root access on the host.
# custom:
#   id: NESTWIKI-COMPOSE-002
#   severity: HIGH
#   recommended_action: Remove the docker.sock volume.
#   input:
#     selector:
#       - type: yaml
package nestwiki.compose.docker_socket

import rego.v1

import data.lib.compose

deny contains msg if {
	some name, service in compose.services
	some volume in service.volumes
	contains(source(volume), "docker.sock")
	msg := sprintf("Service '%s' mounts the Docker socket", [name])
}

source(volume) := parts[0] if {
	parts := split(compose.resolve(volume), ":")
	count(parts) > 1
}

source(volume) := compose.resolve(volume.source)
