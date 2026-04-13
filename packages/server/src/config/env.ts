export const env = {
  port: parseInt(process.env.PORT || '3002', 10),
  wsPort: parseInt(process.env.WS_PORT || '3003', 10),
  host: process.env.HOST || '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://agentcomm:agentcomm_dev@localhost:5433/agentcomm',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6380',
  aipApiUrl: process.env.AIP_API_URL || 'http://localhost:3001',
  aipApiKey: process.env.AIP_API_KEY || '',
  chainId: parseInt(process.env.CHAIN_ID || '84532', 10),
  rpcUrl: process.env.RPC_URL || 'https://sepolia.base.org',
  taskEscrowAddress: process.env.TASK_ESCROW_ADDRESS || '',
  platformTreasuryAddress: process.env.PLATFORM_TREASURY_ADDRESS || '',
} as const;
