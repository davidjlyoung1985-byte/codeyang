[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / ToolContext

# Interface: ToolContext

Defined in: [src/tools/registry.ts:11](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/registry.ts#L11)

## Properties

### anthropicClient

> **anthropicClient**: `Anthropic` \| `null`

Defined in: [src/tools/registry.ts:12](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/registry.ts#L12)

***

### llmClient

> **llmClient**: [`LLMClient`](LLMClient.md) \| `null`

Defined in: [src/tools/registry.ts:13](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/registry.ts#L13)

***

### model

> **model**: `string`

Defined in: [src/tools/registry.ts:14](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/registry.ts#L14)

***

### maxTokens

> **maxTokens**: `number`

Defined in: [src/tools/registry.ts:15](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/registry.ts#L15)

***

### cwd

> **cwd**: `string`

Defined in: [src/tools/registry.ts:16](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/registry.ts#L16)

***

### signal?

> `optional` **signal?**: `AbortSignal`

Defined in: [src/tools/registry.ts:18](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/registry.ts#L18)

可选的取消信号，SIGINT 时触发，用于支持子代理取消
