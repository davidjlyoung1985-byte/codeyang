[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / LLMClient

# Interface: LLMClient

Defined in: [src/agent/LLMClient.ts:117](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/LLMClient.ts#L117)

## Methods

### stream()

> **stream**(`params`): `AsyncIterable`\<`StreamEvent`\>

Defined in: [src/agent/LLMClient.ts:118](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/LLMClient.ts#L118)

#### Parameters

##### params

`StreamParams`

#### Returns

`AsyncIterable`\<`StreamEvent`\>

***

### chat()?

> `optional` **chat**(`params`): `Promise`\<\{ `content`: `string`; \}\>

Defined in: [src/agent/LLMClient.ts:120](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/LLMClient.ts#L120)

#### Parameters

##### params

###### model

`string`

###### maxTokens

`number`

###### messages

`LLMMessage`[]

###### stream

`boolean`

#### Returns

`Promise`\<\{ `content`: `string`; \}\>
