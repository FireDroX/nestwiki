package nestwiki.compose.docker_socket_test

import rego.v1

import data.nestwiki.compose.docker_socket

service(volume) := {"services": {"web": {"volumes": [volume]}}}

test_docker_socket_is_reported if {
	every volume in [
		"/var/run/docker.sock:/var/run/docker.sock",
		"/var/run/docker.sock:/tmp/engine.sock:ro",
		"//var/run/docker.sock:/var/run/docker.sock",
		"${DOCKER_SOCKET:-/var/run/docker.sock}:/var/run/docker.sock",
		"${XDG_RUNTIME_DIR}/docker.sock:/var/run/docker.sock",
		"${DOCKER_SOCKET}:/var/run/docker.sock",
		"/var/run:/var/run:ro",
		"/run/:/host/run",
		"/:/host:ro",
		{"type": "bind", "source": "/", "target": "/host"},
		{"type": "bind", "source": "${DOCKER_SOCKET}", "target": "/var/run/docker.sock"},
		{"type": "bind", "source": "/var/run/docker.sock", "target": "/var/run/docker.sock"},
		{"type": "bind", "source": "${DOCKER_SOCKET:-/run/docker.sock}", "target": "/engine.sock"},
	] {
		docker_socket.deny == {"Service 'web' mounts the Docker socket"} with input as service(volume)
	}
}

test_other_volumes_pass if {
	every volume in [
		"data:/var/lib/mysql",
		"./config:/etc/app:ro",
		"/var/run/app:/run/app",
		"/srv/run:/run",
		"${DATA_DIR}:/data",
		"/var/run/docker.sock",
		"data:/var/run/docker.sock",
		{"type": "volume", "source": "data", "target": "/data"},
		{"type": "tmpfs", "target": "/tmp"},
	] {
		count(docker_socket.deny) == 0 with input as service(volume)
	}
}
