export default function EtpaArchitecture() {
  return (
    <figure className="etpa-diagram" aria-label="ETPA 通过 Velocity 代理的 etpa:bridge 通道连接多个 Minecraft 后端服">
      <div className="etpa-node etpa-proxy-node">
        <span className="etpa-node-label">代理层</span>
        <strong>Velocity</strong>
        <span>ETPA · etpa:bridge</span>
      </div>
      <div className="etpa-route">
        <span>插件消息</span>
      </div>
      <div className="etpa-backend-list">
        <div className="etpa-node">
          <span className="etpa-node-label">Minecraft 后端服</span>
          <strong>Lobby</strong>
          <span>同名通道 · 在线玩家承载</span>
        </div>
        <div className="etpa-node">
          <span className="etpa-node-label">Minecraft 后端服</span>
          <strong>Survival</strong>
          <span>同名通道 · 在线玩家承载</span>
        </div>
      </div>
    </figure>
  );
}
