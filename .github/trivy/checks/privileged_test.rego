package nestwiki.compose.privileged_test

import rego.v1

import data.nestwiki.compose.privileged

service(definition) := {"services": {"web": definition}}

test_privileged_is_reported if {
	every value in [
		true, "true", "True", "TRUE", "${PRIVILEGED:-true}",
		"y", "Y", "${PRIVILEGED:-y}",
		"yes", "Yes", "YES", "${PRIVILEGED:-yes}",
		"on", "On", "ON", "${PRIVILEGED:-on}",
	] {
		privileged.deny == {"Service 'web' runs privileged"} with input as service({"privileged": value})
	}
}

test_unprivileged_passes if {
	every value in [
		false, "false", "False", "n", "no", "No", "off", "OFF",
		"${PRIVILEGED}", "${PRIVILEGED:-false}", "${PRIVILEGED:-no}", "${PRIVILEGED:-off}",
	] {
		count(privileged.deny) == 0 with input as service({"privileged": value})
	}
}
