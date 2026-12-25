package nestwiki.compose.environment_secrets_test

import rego.v1

import data.nestwiki.compose.environment_secrets

service(environment) := {"services": {"web": {"environment": environment}}}

literal_values := [
	"hunter2",
	"pa$$word",
	"${SECRET_VALUE:-hunter2}",
	"${SECRET_VALUE-hunter2}",
	"${SECRET_VALUE:-${OTHER_VALUE:-hunter2}}",
	"prefix-hunter2-${SUFFIX}",
]

test_literal_values_are_reported_in_maps if {
	every value in literal_values {
		environment_secrets.deny == {"Service 'web' sets DB_PASSWORD to a literal value in environment"} with input as service({"DB_PASSWORD": value})
	}
}

test_literal_values_are_reported_in_lists if {
	every value in literal_values {
		environment_secrets.deny == {"Service 'web' sets DB_PASSWORD to a literal value in environment"} with input as service([concat("=", ["DB_PASSWORD", value])])
	}
}

test_message_never_contains_the_value if {
	every environment in [
		{"API_TOKEN": "hunter2"},
		{"API_TOKEN": "${API_TOKEN:-hunter2}"},
		["API_TOKEN=hunter2"],
		["API_TOKEN=${API_TOKEN:-hunter2}"],
		["${API_TOKEN:-c2VjcmV0cGFzcw==}"],
	] {
		messages := environment_secrets.deny with input as service(environment)
		count(messages) == 1
		every message in messages {
			not contains(message, "hunter2")
			not contains(message, "c2VjcmV0")
		}
	}
}

test_keys_that_are_not_variable_names_are_not_printed if {
	expected := {"Service 'web' sets a variable to a literal value in environment"}

	environment_secrets.deny == expected with input as service(["${API_TOKEN:-c2VjcmV0cGFzcw==}"])
	environment_secrets.deny == expected with input as service({"${API_TOKEN:-c2VjcmV0cGFzcw}": "hunter2"})
}

test_numbers_and_booleans_are_literals if {
	count(environment_secrets.deny) == 2 with input as service({"PIN_PASSWORD": 1234, "APP_KEY": true})
}

test_sensitive_keys_are_reported_in_any_case if {
	every key in ["PASSWORD", "MARIADB_ROOT_PASSWORD", "jwt_secret", "SECRET_KEY_BASE", "NPM_TOKEN", "AccessKey", "API_KEY", "DB_PASS", "MYSQL_PWD"] {
		count(environment_secrets.deny) == 1 with input as service({key: "hunter2"})
	}
}

test_other_keys_pass if {
	every key in ["DB_HOST", "KEY_ID", "CSP_FRAME_ANCESTORS", "MARIADB_DATABASE", "BYPASS", "TOKEN_TTL", "TOKEN_EXPIRY", "PASSWORD_MIN_LENGTH", "JWT_PUBLIC_KEY", "VITE_TURNSTILE_SITE_KEY", "MARIADB_RANDOM_ROOT_PASSWORD", "MARIADB_ALLOW_EMPTY_ROOT_PASSWORD"] {
		count(environment_secrets.deny) == 0 with input as service({key: "hunter2"})
	}
}

references := [
	"",
	"${DB_PASSWORD}",
	"$DB_PASSWORD",
	"${DB_PASSWORD:?missing}",
	"${DB_PASSWORD?missing}",
	"${DB_PASSWORD:?set DB_PASSWORD in $ENV_FILE}",
	"${DB_PASSWORD:-}",
	"${DB_PASSWORD-}",
	"${DB_PASSWORD:-${FALLBACK_PASSWORD}}",
	"${DB_PASSWORD:-$FALLBACK_PASSWORD}",
	"${DB_PASSWORD:+}",
	"${USER_PART}${PASSWORD_PART}",
]

test_references_pass_in_maps if {
	every value in references {
		count(environment_secrets.deny) == 0 with input as service({"DB_PASSWORD": value})
	}
}

test_references_pass_in_lists if {
	every value in references {
		count(environment_secrets.deny) == 0 with input as service([concat("=", ["DB_PASSWORD", value])])
	}
}

test_null_and_valueless_entries_pass if {
	count(environment_secrets.deny) == 0 with input as service({"DB_PASSWORD": null})
	count(environment_secrets.deny) == 0 with input as service(["DB_PASSWORD"])
}

file_keys := ["MARIADB_ROOT_PASSWORD_FILE", "jwt_secret_file", "Npm_Token_File", "API_KEY_FILE"]

test_file_keys_pass_in_maps if {
	every key in file_keys {
		count(environment_secrets.deny) == 0 with input as service({key: "/run/secrets/value"})
	}
}

test_file_keys_pass_in_lists if {
	every key in file_keys {
		count(environment_secrets.deny) == 0 with input as service([concat("=", [key, "/run/secrets/value"])])
	}
}

test_literal_secret_next_to_its_file_key_is_reported if {
	expected := {"Service 'web' sets MARIADB_ROOT_PASSWORD to a literal value in environment"}

	environment_secrets.deny == expected with input as service({
		"MARIADB_ROOT_PASSWORD": "hunter2",
		"MARIADB_ROOT_PASSWORD_FILE": "/run/secrets/root",
	})

	environment_secrets.deny == expected with input as service([
		"MARIADB_ROOT_PASSWORD=hunter2",
		"MARIADB_ROOT_PASSWORD_FILE=/run/secrets/root",
	])
}

test_password_in_a_url_is_reported if {
	expected := {"Service 'web' sets DATABASE_URL to a literal value in environment"}

	environment_secrets.deny == expected with input as service({"DATABASE_URL": "mysql://root:hunter2@db:3306/wiki"})
	environment_secrets.deny == expected with input as service(["DATABASE_URL=mysql://root:hunter2@db:3306/wiki"])
}

test_urls_without_a_literal_password_pass if {
	every url in [
		"mysql://root:${DB_PASSWORD}@db:3306/wiki",
		"mysql://db:3306/wiki",
		"https://example.test:8443/a@b",
	] {
		count(environment_secrets.deny) == 0 with input as service({"DATABASE_URL": url})
	}
}
