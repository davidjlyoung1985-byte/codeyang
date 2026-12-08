[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / checkPermission

# Function: checkPermission()

> **checkPermission**(`category`, `input`): `Promise`\<\{ `level`: `PermissionLevel`; `reason?`: `string`; \}\>

Defined in: [src/permission/index.ts:382](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/permission/index.ts#L382)

Check a command/path against permission rules.
Returns the effective permission level and reason.

## Parameters

### category

`"network"` \| `"file"` \| `"bash"`

### input

`string`

## Returns

`Promise`\<\{ `level`: `PermissionLevel`; `reason?`: `string`; \}\>
