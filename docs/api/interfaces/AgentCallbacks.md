[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / AgentCallbacks

# Interface: AgentCallbacks

Defined in: [src/agent/core/types.ts:35](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L35)

## Properties

### onUserMessage?

> `optional` **onUserMessage?**: (`text`) => `void`

Defined in: [src/agent/core/types.ts:36](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L36)

#### Parameters

##### text

`string`

#### Returns

`void`

***

### onAgentText?

> `optional` **onAgentText?**: (`text`) => `void`

Defined in: [src/agent/core/types.ts:37](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L37)

#### Parameters

##### text

`string`

#### Returns

`void`

***

### onAgentDelta?

> `optional` **onAgentDelta?**: (`text`) => `void`

Defined in: [src/agent/core/types.ts:38](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L38)

#### Parameters

##### text

`string`

#### Returns

`void`

***

### onThinkingDelta?

> `optional` **onThinkingDelta?**: (`text`) => `void`

Defined in: [src/agent/core/types.ts:40](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L40)

Reasoning-model chain-of-thought. Displayed separately from the answer.

#### Parameters

##### text

`string`

#### Returns

`void`

***

### onToolBatch?

> `optional` **onToolBatch?**: (`total`) => `void`

Defined in: [src/agent/core/types.ts:41](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L41)

#### Parameters

##### total

`number`

#### Returns

`void`

***

### onToolStart?

> `optional` **onToolStart?**: (`name`, `args`) => `void`

Defined in: [src/agent/core/types.ts:42](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L42)

#### Parameters

##### name

`string`

##### args

`Record`\<`string`, `unknown`\>

#### Returns

`void`

***

### onToolResult?

> `optional` **onToolResult?**: (`name`, `output`, `isError`) => `void`

Defined in: [src/agent/core/types.ts:43](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L43)

#### Parameters

##### name

`string`

##### output

`string`

##### isError

`boolean`

#### Returns

`void`

***

### onQuestion?

> `optional` **onQuestion?**: (`question`, `options?`) => `void`

Defined in: [src/agent/core/types.ts:44](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L44)

#### Parameters

##### question

`string`

##### options?

`object`[]

#### Returns

`void`

***

### onError?

> `optional` **onError?**: (`err`) => `void`

Defined in: [src/agent/core/types.ts:45](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/core/types.ts#L45)

#### Parameters

##### err

`string`

#### Returns

`void`
