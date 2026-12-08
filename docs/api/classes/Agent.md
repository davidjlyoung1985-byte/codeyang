[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / Agent

# Class: Agent

Defined in: [src/agent/Agent.ts:45](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L45)

Library entry point.

`src/index.ts` is the CLI (`#!/usr/bin/env node`, zero exports), so
`import ... from 'codeyang'` resolved to a module with nothing in it.
This file is the actual public API surface for programmatic use.

Design rule: only re-export things that are safe to load. Nothing here may
read stdin, start a server, spawn processes or call process.exit at import
time — importing a library must not have side effects.

## Constructors

### Constructor

> **new Agent**(`qtContext?`): `Agent`

Defined in: [src/agent/Agent.ts:49](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L49)

#### Parameters

##### qtContext?

`QtContext`

#### Returns

`Agent`

## Accessors

### pendingFeedback

#### Get Signature

> **get** **pendingFeedback**(): `boolean`

Defined in: [src/agent/Agent.ts:135](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L135)

##### Returns

`boolean`

***

### apiKeySet

#### Get Signature

> **get** **apiKeySet**(): `boolean`

Defined in: [src/agent/Agent.ts:276](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L276)

##### Returns

`boolean`

***

### checkpointCount

#### Get Signature

> **get** **checkpointCount**(): `number`

Defined in: [src/agent/Agent.ts:311](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L311)

##### Returns

`number`

***

### isThinking

#### Get Signature

> **get** **isThinking**(): `boolean`

Defined in: [src/agent/Agent.ts:337](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L337)

##### Returns

`boolean`

***

### waitingForAnswer

#### Get Signature

> **get** **waitingForAnswer**(): `boolean`

Defined in: [src/agent/Agent.ts:341](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L341)

##### Returns

`boolean`

## Methods

### setCallbacks()

> **setCallbacks**(`cbs`): `void`

Defined in: [src/agent/Agent.ts:124](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L124)

#### Parameters

##### cbs

[`AgentCallbacks`](../interfaces/AgentCallbacks.md)

#### Returns

`void`

***

### setWatcher()

> **setWatcher**(`watcher`): `void`

Defined in: [src/agent/Agent.ts:128](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L128)

#### Parameters

##### watcher

`WatcherSystem` \| `null`

#### Returns

`void`

***

### setVerificationPipeline()

> **setVerificationPipeline**(`pipeline`): `void`

Defined in: [src/agent/Agent.ts:131](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L131)

#### Parameters

##### pipeline

`VerificationPipeline` \| `null`

#### Returns

`void`

***

### getLLMClient()

> **getLLMClient**(): [`LLMClient`](../interfaces/LLMClient.md)

Defined in: [src/agent/Agent.ts:139](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L139)

#### Returns

[`LLMClient`](../interfaces/LLMClient.md)

***

### getReflexionEngine()

> **getReflexionEngine**(): `ReflexionEngine`

Defined in: [src/agent/Agent.ts:142](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L142)

#### Returns

`ReflexionEngine`

***

### getPlanner()

> **getPlanner**(): `Planner`

Defined in: [src/agent/Agent.ts:145](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L145)

#### Returns

`Planner`

***

### getTracer()

> **getTracer**(): `Tracer`

Defined in: [src/agent/Agent.ts:150](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L150)

#### Returns

`Tracer`

***

### getCircuitBreakerManager()

> **getCircuitBreakerManager**(): `CircuitBreakerManager`

Defined in: [src/agent/Agent.ts:153](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L153)

#### Returns

`CircuitBreakerManager`

***

### getGateway()

> **getGateway**(): `Gateway`

Defined in: [src/agent/Agent.ts:156](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L156)

#### Returns

`Gateway`

***

### getCurrentTraceId()

> **getCurrentTraceId**(): `string`

Defined in: [src/agent/Agent.ts:159](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L159)

#### Returns

`string`

***

### getHarnessStatus()

> **getHarnessStatus**(): `Record`\<`string`, `unknown`\>

Defined in: [src/agent/Agent.ts:163](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L163)

#### Returns

`Record`\<`string`, `unknown`\>

***

### getStats()

> **getStats**(): `object`

Defined in: [src/agent/Agent.ts:198](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L198)

#### Returns

`object`

##### tokens

> **tokens**: `object`

###### tokens.input

> **input**: `number`

###### tokens.output

> **output**: `number`

###### tokens.total

> **total**: `number`

###### tokens.cacheRead?

> `optional` **cacheRead?**: `number`

###### tokens.cacheCreation?

> `optional` **cacheCreation?**: `number`

##### turns

> **turns**: `number`

##### toolWeights

> **toolWeights**: `object`[]

***

### getMessages()

> **getMessages**(): [`Message`](../interfaces/Message.md)[]

Defined in: [src/agent/Agent.ts:217](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L217)

#### Returns

[`Message`](../interfaces/Message.md)[]

***

### reset()

> **reset**(): `void`

Defined in: [src/agent/Agent.ts:221](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L221)

#### Returns

`void`

***

### run()

> **run**(`userMsg`): `Promise`\<`void`\>

Defined in: [src/agent/Agent.ts:231](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L231)

Main entry point: run a user message through the agent loop.

#### Parameters

##### userMsg

`string`

#### Returns

`Promise`\<`void`\>

***

### getClosedLoopStatus()

> **getClosedLoopStatus**(): `Record`\<`string`, `unknown`\>

Defined in: [src/agent/Agent.ts:235](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L235)

#### Returns

`Record`\<`string`, `unknown`\>

***

### getTokenUsage()

> **getTokenUsage**(): `object`

Defined in: [src/agent/Agent.ts:280](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L280)

#### Returns

`object`

##### inputTokens

> **inputTokens**: `number`

##### outputTokens

> **outputTokens**: `number`

##### cacheReadTokens

> **cacheReadTokens**: `number`

##### cacheCreationTokens

> **cacheCreationTokens**: `number`

***

### getCacheHitRate()

> **getCacheHitRate**(): `number`

Defined in: [src/agent/Agent.ts:285](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L285)

Share of input tokens served from the prompt cache (0-1); 0 when caching is off.

#### Returns

`number`

***

### saveCheckpoint()

> **saveCheckpoint**(): `number`

Defined in: [src/agent/Agent.ts:289](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L289)

#### Returns

`number`

***

### restoreCheckpoint()

> **restoreCheckpoint**(): `boolean`

Defined in: [src/agent/Agent.ts:294](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L294)

#### Returns

`boolean`

***

### listCheckpoints()

> **listCheckpoints**(): `object`[]

Defined in: [src/agent/Agent.ts:301](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L301)

#### Returns

`object`[]

***

### getToolStats()

> **getToolStats**(): `ReadonlyMap`\<`string`, \{ `calls`: `number`; `totalMs`: `number`; `errors`: `number`; \}\>

Defined in: [src/agent/Agent.ts:307](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L307)

#### Returns

`ReadonlyMap`\<`string`, \{ `calls`: `number`; `totalMs`: `number`; `errors`: `number`; \}\>

***

### answerQuestion()

> **answerQuestion**(`answer`): `void`

Defined in: [src/agent/Agent.ts:315](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L315)

#### Parameters

##### answer

`string`

#### Returns

`void`

***

### cancelQuestion()

> **cancelQuestion**(): `void`

Defined in: [src/agent/Agent.ts:319](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L319)

#### Returns

`void`

***

### cancelRunningTools()

> **cancelRunningTools**(): `void`

Defined in: [src/agent/Agent.ts:323](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L323)

#### Returns

`void`

***

### stopThinking()

> **stopThinking**(): `void`

Defined in: [src/agent/Agent.ts:330](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L330)

Stop the current thinking/streaming process

#### Returns

`void`

***

### recordToolCall()

> **recordToolCall**(`name`, `ms`, `isError`): `void`

Defined in: [src/agent/Agent.ts:345](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L345)

#### Parameters

##### name

`string`

##### ms

`number`

##### isError

`boolean`

#### Returns

`void`

***

### loadMessages()

> **loadMessages**(`msgs`): `void`

Defined in: [src/agent/Agent.ts:352](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L352)

Restore history from saved messages including tool_result blocks.

#### Parameters

##### msgs

[`Message`](../interfaces/Message.md)[]

#### Returns

`void`

***

### exportMessages()

> **exportMessages**(): [`Message`](../interfaces/Message.md)[]

Defined in: [src/agent/Agent.ts:382](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/agent/Agent.ts#L382)

Serialize history preserving tool_result blocks for session persistence.

#### Returns

[`Message`](../interfaces/Message.md)[]
