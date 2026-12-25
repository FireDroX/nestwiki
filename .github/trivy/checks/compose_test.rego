package nestwiki.compose_suite_test

import rego.v1

import data.nestwiki.compose

unusual_documents := [
	null,
	[],
	"text",
	3,
	{},
	{"services": null},
	{"services": "web"},
	{"services": [{"privileged": true, "pid": "host", "ports": [3000]}]},
	{"services": {}},
	{"services": {"web": null}},
	{"services": {"web": "nginx"}},
	{"services": {"web": []}},
	{"services": {"web": {
		"privileged": null,
		"network_mode": null,
		"pid": {},
		"cap_add": null,
		"environment": null,
		"ports": null,
		"volumes": null,
	}}},
	{"services": {"web": {
		"cap_add": [null, 1, {}],
		"environment": [null, 1, {}],
		"ports": [null, []],
		"volumes": [null, 1, {}, []],
	}}},
	{"services": {"web": {
		"cap_add": "ALL",
		"environment": "PASSWORD=hunter2",
		"ports": "3000",
		"volumes": "/var/run/docker.sock:/var/run/docker.sock",
	}}},
	{"services": {"web": {"environment": {"DB_PASSWORD": null, "API_TOKEN": [], "APP_KEY": {}}}}},
	{"on": {"push": null}, "jobs": {"test": {"services": {"db": {"privileged": true, "ports": ["3306:3306"]}}}}},
	{"version": 2, "updates": [{"package-ecosystem": "npm"}]},
]

all_messages contains message if some message in compose[_].deny

test_every_check_is_silent_on_unusual_documents if {
	every document in unusual_documents {
		count(all_messages) == 0 with input as document
	}
}

test_every_check_fires_on_one_bad_service if {
	count(all_messages) == 6 with input as {"services": {"web": {
		"privileged": true,
		"pid": "host",
		"cap_add": ["ALL"],
		"environment": ["DB_PASSWORD=hunter2"],
		"ports": ["80:80"],
		"volumes": ["/var/run/docker.sock:/var/run/docker.sock"],
	}}}
}
