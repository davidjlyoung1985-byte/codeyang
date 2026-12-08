[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / EnvSpec

# Interface: EnvSpec

Defined in: [src/config/env.ts:36](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L36)

## Properties

### name

> **name**: `string`

Defined in: [src/config/env.ts:38](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L38)

Variable name.

***

### kind

> **kind**: [`EnvKind`](../type-aliases/EnvKind.md)

Defined in: [src/config/env.ts:39](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L39)

***

### category

> **category**: [`EnvCategory`](../type-aliases/EnvCategory.md)

Defined in: [src/config/env.ts:40](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L40)

***

### description

> **description**: `string`

Defined in: [src/config/env.ts:42](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L42)

Human-readable description shown by `--help`.

***

### default?

> `optional` **default?**: `string` \| `number` \| `boolean`

Defined in: [src/config/env.ts:44](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L44)

Default applied when unset. Undefined means "no default; caller decides".

***

### choices?

> `optional` **choices?**: readonly `string`[]

Defined in: [src/config/env.ts:46](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L46)

Values accepted for enum-like variables.

***

### secret?

> `optional` **secret?**: `boolean`

Defined in: [src/config/env.ts:48](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L48)

Hide the value in `--help` (tokens, keys).
