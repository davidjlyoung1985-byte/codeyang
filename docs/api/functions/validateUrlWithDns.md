[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / validateUrlWithDns

# Function: validateUrlWithDns()

> **validateUrlWithDns**(`url`): `Promise`\<`string` \| `null`\>

Defined in: [src/tools/NetworkTool.ts:98](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/tools/NetworkTool.ts#L98)

综合 URL 安全校验：
1. 协议白名单
2. IP 字面量直接拦截
3. 危险主机名快速拦截（免 DNS）
4. DNS 解析后检查 IP 是否落入内网范围

## Parameters

### url

`string`

## Returns

`Promise`\<`string` \| `null`\>
