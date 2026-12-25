# METADATA
# title: Secret written in clear in a compose file
# description: A secret written in a compose file, directly or as the default of a variable, is readable by anyone who can read the repository.
# custom:
#   id: NESTWIKI-COMPOSE-006
#   severity: HIGH
#   recommended_action: Reference a variable without a default, for example ${DB_PASSWORD}, and set it in an untracked .env file.
#   input:
#     selector:
#       - type: yaml
package nestwiki.compose.environment_secrets

import rego.v1

import data.lib.compose

deny contains msg if {
	some name, service in compose.services
	some variable in variables(service.environment)
	[key, value] := variable
	literal_secret(upper(key), compose.resolve(value))
	msg := sprintf("Service '%s' sets %s to a literal value in environment", [name, label(key)])
}

label(key) := key if {
	regex.match(`^[A-Za-z_][A-Za-z0-9_.-]*$`, key)
} else := "a variable"

variables(environment) := {[key, value] | some key, value in environment} if is_object(environment)

variables(environment) := {[parts[0], value] |
	some entry in environment
	parts := split(entry, "=")
	count(parts) > 1
	value := concat("=", array.slice(parts, 1, count(parts)))
} if {
	is_array(environment)
}

literal_secret(key, value) if {
	value != ""
	sensitive(key)
	not harmless(key)
}

literal_secret(_, value) if regex.match(`://[^/@:]*:[^/@]+@`, value)

sensitive(key) if {
	some word in ["PASSWORD", "SECRET", "TOKEN"]
	contains(key, word)
}

sensitive(key) if regex.match(`(KEY|(^|_)(PASS|PWD))$`, key)

harmless(key) if regex.match(`_(FILE|TTL|EXPIRY|EXPIRES_IN|LENGTH)$`, key)

harmless(key) if regex.match(`(^|_)(PUBLIC|SITE)_KEY$`, key)

harmless(key) if regex.match(`_(RANDOM_ROOT|ALLOW_EMPTY(_ROOT)?)_PASSWORD$`, key)
