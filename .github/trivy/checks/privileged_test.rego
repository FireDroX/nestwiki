package nestwiki.compose.privileged_test

import rego.v1

import data.nestwiki.compose.privileged

service(definition) := {"services": {"web": definition}}

test_privileged_is_reported if {
	every value in [true, "true", "${PRIVILEGED:-true}"] {
		privileged.deny == {"Service 'web' runs privileged"} with input as service({"privileged": value})
	}
}

test_unprivileged_passes if {
	every value in [false, "false", "${PRIVILEGED}", "${PRIVILEGED:-false}"] {
		count(privileged.deny) == 0 with input as service({"privileged": value})
	}
}
