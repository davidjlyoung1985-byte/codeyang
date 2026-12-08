[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / findPathViolations

# Function: findPathViolations()

> **findPathViolations**(`toolName`, `args`): `PathViolation`[]

Defined in: [src/tools/pathGuard.ts:83](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/pathGuard.ts#L83)

Validate every path-like argument in `args`.

Returns the list of violations (empty when everything is allowed). It does
not throw, so the caller can format a single readable refusal listing every
offending argument rather than the first one.

## Parameters

### toolName

`string`

### args

`Record`\<`string`, `unknown`\>

## Returns

`PathViolation`[]
