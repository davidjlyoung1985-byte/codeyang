[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / validateUrlLiteral

# Function: validateUrlLiteral()

> **validateUrlLiteral**(`url`, `allowPrivate?`): `void`

Defined in: [src/security/ssrf.ts:192](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/security/ssrf.ts#L192)

Validate URL to prevent SSRF attacks

── SCOPE: NO DNS RESOLUTION ──
This function classifies the **hostname literal only**. It does not resolve
the name, so a public hostname that points at an internal address
(`127.0.0.1.nip.io`, `localtest.me`, an attacker-controlled A record) passes.
That is a deliberate split — `tools/NetworkTool.ts#validateUrl` adds a DNS
lookup and is the entry point every network tool actually uses — but this
module is exported as a public API (`codeyang/security`), and a function
named `validateUrl` reads like a complete check.

If you are guarding a request with this function alone, you must resolve the
hostname yourself and re-check the answer, and again after any redirect:

    validateUrl(url);
    const addrs = await dns.lookup(new URL(url).hostname, { all: true });
    for (const a of addrs) if (isPrivateIP(a.address)) throw …;

Prefer `tools/NetworkTool.ts#validateUrl` unless you specifically need the
synchronous, dependency-free subset.

## Parameters

### url

`string`

The URL to validate

### allowPrivate?

`boolean` = `false`

Whether to allow private IP ranges (default: false)

## Returns

`void`

## Throws

Error if URL is dangerous
