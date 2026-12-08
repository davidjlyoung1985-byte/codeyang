[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / envBool

# Function: envBool()

> **envBool**(`name`, `fallback?`): `boolean`

Defined in: [src/config/envReader.ts:77](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/envReader.ts#L77)

Booleans accept 'true'/'1'/'yes' and 'false'/'0'/'no' (case-insensitive).

Deliberately stricter than `Boolean(process.env.X)`, which treats the string
"false" as truthy — the bug behind `CODEYANG_AUTO_VERIFY=false` still
enabling verification.

## Parameters

### name

`string`

### fallback?

`boolean`

## Returns

`boolean`
