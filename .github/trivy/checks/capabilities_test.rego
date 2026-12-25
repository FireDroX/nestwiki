package nestwiki.compose.capabilities_test

import rego.v1

import data.nestwiki.compose.capabilities

service(capability) := {"services": {"web": {"cap_add": [capability]}}}

test_dangerous_capabilities_are_reported if {
	every entry in ["ALL", "all", "CAP_ALL", "SYS_ADMIN", "sys_admin", "CAP_SYS_ADMIN", "cap_sys_admin", "${CAP:-SYS_ADMIN}"] {
		count(capabilities.deny) == 1 with input as service(entry)
	}
}

test_message_names_the_capability if {
	capabilities.deny == {"Service 'web' adds the SYS_ADMIN capability"} with input as service("cap_sys_admin")
}

test_other_capabilities_pass if {
	every entry in ["NET_ADMIN", "CAP_CHOWN", "NET_BIND_SERVICE", "${CAP}"] {
		count(capabilities.deny) == 0 with input as service(entry)
	}
}
