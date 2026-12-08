**codeyang v2.0.1**

***

# codeyang v2.0.1

## Enumerations

- [ErrorCode](enumerations/ErrorCode.md)

## Classes

- [Agent](classes/Agent.md)
- [CodeYangError](classes/CodeYangError.md)

## Interfaces

- [LLMClient](interfaces/LLMClient.md)
- [AgentCallbacks](interfaces/AgentCallbacks.md)
- [EnvSpec](interfaces/EnvSpec.md)
- [Config](interfaces/Config.md)
- [ToolContext](interfaces/ToolContext.md)
- [ToolResult](interfaces/ToolResult.md)
- [Message](interfaces/Message.md)
- [ToolCall](interfaces/ToolCall.md)
- [ToolDefinition](interfaces/ToolDefinition.md)

## Type Aliases

- [EnvKind](type-aliases/EnvKind.md)
- [EnvCategory](type-aliases/EnvCategory.md)

## Variables

- [ENV\_SPECS](variables/ENV_SPECS.md)
- [tools](variables/tools.md)
- [VERSION](variables/VERSION.md)

## Functions

- [createLLMClient](functions/createLLMClient.md)
- [buildBaseSystemPrompt](functions/buildBaseSystemPrompt.md)
- [getEnvSpec](functions/getEnvSpec.md)
- [envNames](functions/envNames.md)
- [envByCategory](functions/envByCategory.md)
- [renderEnvHelp](functions/renderEnvHelp.md)
- [envString](functions/envString.md)
- [envInt](functions/envInt.md)
- [envFloat](functions/envFloat.md)
- [envBool](functions/envBool.md)
- [envList](functions/envList.md)
- [envSecret](functions/envSecret.md)
- [loadConfig](functions/loadConfig.md)
- [getConfig](functions/getConfig.md)
- [reloadConfig](functions/reloadConfig.md)
- [clearConfigCache](functions/clearConfigCache.md)
- [checkPermission](functions/checkPermission.md)
- [getConfigGeneration](functions/getConfigGeneration.md)
- [isPrivateIP](functions/isPrivateIP.md)
- [validateUrlLiteral](functions/validateUrlLiteral.md)
- [validateUrlWithDns](functions/validateUrlWithDns.md)
- [findPathViolations](functions/findPathViolations.md)
- [formatPathViolations](functions/formatPathViolations.md)
- [getTool](functions/getTool.md)
- [toolSchemas](functions/toolSchemas.md)

## References

### validateUrl

Renames and re-exports [validateUrlLiteral](functions/validateUrlLiteral.md)
