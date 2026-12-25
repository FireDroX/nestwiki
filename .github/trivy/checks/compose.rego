# METADATA
# custom:
#   library: true
package lib.compose

import rego.v1

services[name] := service if {
	is_object(input.services)
	some name, service in input.services
	is_object(service)
}

text(value) := value if is_string(value)

text(value) := sprintf("%v", [value]) if is_number(value)

text(value) := sprintf("%v", [value]) if is_boolean(value)

resolve(value) := replace(expand(expand(expand(replace(text(value), "$$", "\u0001")))), "\u0001", "$")

expand(value) := expanded if {
	bare := regex.replace(value, `\$[A-Za-z_][A-Za-z0-9_]*`, "")
	defaulted := regex.replace(bare, `\$\{[A-Za-z_][A-Za-z0-9_]*:?-([^${}]*)\}`, "$1")
	expanded := regex.replace(defaulted, `\$\{[A-Za-z_][A-Za-z0-9_]*(:?[?+][^${}]*)?\}`, "")
}
