[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / ToolDefinition

# Interface: ToolDefinition

Defined in: [src/types.ts:29](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/types.ts#L29)

## Properties

### name

> **name**: `string`

Defined in: [src/types.ts:30](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/types.ts#L30)

***

### description

> **description**: `string`

Defined in: [src/types.ts:31](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/types.ts#L31)

***

### parameters

> **parameters**: `Record`\<`string`, `unknown`\>

Defined in: [src/types.ts:32](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/types.ts#L32)

***

### execute

> **execute**: (`args`) => `Promise`\<`string`\>

Defined in: [src/types.ts:33](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/types.ts#L33)

#### Parameters

##### args

`Record`\<`string`, `unknown`\>

#### Returns

`Promise`\<`string`\>
