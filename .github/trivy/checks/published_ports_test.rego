package nestwiki.compose.published_ports_test

import rego.v1

import data.nestwiki.compose.published_ports

service(port) := {"services": {"web": {"ports": [port]}}}

test_ports_on_every_interface_are_reported if {
	every port in [
		3000,
		"3000",
		"3000:3000",
		"3000-3005",
		"3000-3005:3000-3005",
		"6060:6060/udp",
		"0.0.0.0:80:80",
		"0.0.0.0::80",
		"0.0.0.0:53:53/udp",
		"[::]:80:80",
		":::80:80",
		":80:80",
		"${PORT:-3000}:3000",
		"${PORT}:3000",
		"${BIND_ADDRESS}:3000:3000",
		"$BIND_ADDRESS:3000:3000",
		"${BIND_ADDRESS:?set it}:3000:3000",
		"${BIND_ADDRESS:-}:3000:3000",
		"${BIND_ADDRESS:-0.0.0.0}:3000:3000",
		"${BIND_ADDRESS-0.0.0.0}:3000:3000",
		"${BIND_ADDRESS:-[::]}:3000:3000",
		"${BIND_ADDRESS:-::}:3000:3000",
		"${BIND_ADDRESS:-${FALLBACK_ADDRESS}}:3000:3000",
		"${BIND_ADDRESS:-${FALLBACK_ADDRESS:-0.0.0.0}}:3000:3000",
		{"target": 80},
		{"target": 80, "published": "8080"},
		{"target": 80, "published": 8080, "host_ip": null},
		{"target": 80, "published": 8080, "host_ip": "0.0.0.0"},
		{"target": 80, "published": 8080, "host_ip": "::"},
		{"target": 80, "published": 8080, "host_ip": "${BIND_ADDRESS}"},
	] {
		count(published_ports.deny) == 1 with input as service(port)
	}
}

test_ports_bound_to_one_address_pass if {
	every port in [
		"127.0.0.1:80:80",
		"127.0.0.1::80",
		"127.0.0.1:3000-3005:3000-3005",
		"127.0.0.1:53:53/udp",
		"192.168.1.10:80:80",
		"[::1]:80:80",
		"::1:80:80",
		"${BIND_ADDRESS:-127.0.0.1}:3000:3000",
		"${BIND_ADDRESS-127.0.0.1}:3000:3000",
		"${BIND_ADDRESS:-[::1]}:${PORT:-3000}:3000",
		"${BIND_ADDRESS:-${FALLBACK_ADDRESS:-127.0.0.1}}:3000:3000",
		{"target": 80, "published": 8080, "host_ip": "127.0.0.1"},
		{"target": 80, "host_ip": "::1"},
		{"target": 80, "host_ip": "${BIND_ADDRESS:-127.0.0.1}"},
	] {
		count(published_ports.deny) == 0 with input as service(port)
	}
}

test_message_names_the_service_and_port if {
	published_ports.deny == {"Service 'web' publishes port ${PORT:-3000}:3000 on every interface"} with input as service("${PORT:-3000}:3000")
	published_ports.deny == {"Service 'web' publishes port 80 on every interface"} with input as service({"target": 80})
}

test_exposed_ports_pass if {
	count(published_ports.deny) == 0 with input as {"services": {"web": {"expose": ["3000"]}}}
}
