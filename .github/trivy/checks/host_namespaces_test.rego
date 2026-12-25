package nestwiki.compose.host_namespaces_test

import rego.v1

import data.nestwiki.compose.host_namespaces

service(definition) := {"services": {"web": definition}}

test_host_namespaces_are_reported if {
	every key in ["network_mode", "pid", "ipc"] {
		host_namespaces.deny == {sprintf("Service 'web' sets %s to host", [key])} with input as service({key: "host"})
	}
}

test_host_default_is_reported if {
	count(host_namespaces.deny) == 1 with input as service({"network_mode": "${NETWORK_MODE:-host}"})
}

test_other_namespaces_pass if {
	every definition in [
		{"network_mode": "bridge"},
		{"network_mode": "service:db"},
		{"network_mode": "${NETWORK_MODE}"},
		{"pid": "service:db"},
		{"ipc": "shareable"},
		{"hostname": "host"},
	] {
		count(host_namespaces.deny) == 0 with input as service(definition)
	}
}
