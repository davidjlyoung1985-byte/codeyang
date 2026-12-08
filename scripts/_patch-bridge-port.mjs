import fs from 'node:fs';

const p = 'src/bridge/server.ts';
const lines = fs.readFileSync(p, 'utf8').split('\n');

const start = 576; // 0-indexed
const end = 603; // exclusive

const replacement = `  const requestedPort = state.config.port;

  return new Promise((resolve) => {
    server.listen(requestedPort, state.config.host, () => {
      // \`port: 0\` 表示「让内核挑一个空闲端口」。此时必须回报
      // server.address().port，而不是把请求值 0 原样返回——否则调用方
      // 拿到 port 0，连不上，看到的却是一个像网络故障的 EADDRNOTAVAIL。
      const address = server.address();
      const actualPort =
        typeof address === 'object' && address !== null ? address.port : requestedPort;

      console.log('');
      console.log('  ╔══════════════════════════════════════════╗');
      console.log('  ║      CodeYang ↔ Claude Code Bridge       ║');
      console.log('  ╠══════════════════════════════════════════╣');
      console.log(\`  ║ Server:  http://\${state.config.host}:\${actualPort}      ║\`);
      console.log(\`  ║ WS:      ws://\${state.config.host}:\${actualPort}        ║\`);
      // 原来这里打印 token 前 16 位，方便首次上手，但也把凭据写进了
      // stdout 与任何采集控制台输出的地方。改为只说明它在哪。
      console.log(\`  ║ Token:   已写入 \${AUTH_TOKEN_FILE}        ║\`);
      console.log(\`  ║ Shared:  \${SHARED_DIR}  ║\`);
      console.log('  ╚══════════════════════════════════════════╝');
      console.log('');

      resolve({
        server,
        port: actualPort,
        token: state.authToken,
        stop: async () => {
          // 真正等到 socket 关闭完成再返回。原来的 fire-and-forget close()
          // 让端口在一小段时间内仍被占用，紧接着重启就会 EADDRINUSE。
          for (const sockets of state.connectedAgents.values()) {
            for (const ws of sockets) ws.terminate();
          }
          state.connectedAgents.clear();

          await new Promise<void>((done) => {
            wss.close(() => {
              server.close(() => done());
            });
          });
        },
      });`;

console.log('HEAD before:', JSON.stringify(lines[start]));
console.log('TAIL before:', JSON.stringify(lines[end - 1]));

lines.splice(start, end - start, ...replacement.split('\n'));
fs.writeFileSync(p, lines.join('\n'), 'utf8');
console.log('done');
