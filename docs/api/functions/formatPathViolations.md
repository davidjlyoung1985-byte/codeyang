[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / formatPathViolations

# Function: formatPathViolations()

> **formatPathViolations**(`toolName`, `violations`): `string`

Defined in: [src/tools/pathGuard.ts:113](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/pathGuard.ts#L113)

Turn violations into the message the model sees.

Phrased as a hard refusal, not a tool error: the model must not read this as
"try a different path".

## Parameters

### toolName

`string`

### violations

`PathViolation`[]

## Returns

`string`
