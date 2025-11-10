import express from "express";
import axios from "axios";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
app.use(cors());

const PORT = 3000;

// 🔑 Steam credentials
const steamAPIKey = "075814A97EC317DBC3BA98AF053FCFEB";
const steamID = "76561199376164161";
const cs2AppID = 730;

// 📁 Rutas correctas
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicPath = path.join(__dirname, "..", "public");

app.use(express.static(publicPath));

// 🌐 Ruta raíz
app.get("/", (req, res) => {
  res.sendFile(path.join(publicPath, "index.html"));
});

// 🧑 Perfil del jugador
app.get("/api/player", async (req, res) => {
  try {
    const response = await axios.get("https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/", {
      params: { key: steamAPIKey, steamids: steamID },
    });

    const player = response.data.response.players[0];
    res.json({
      personaname: player.personaname,
      avatarfull: player.avatarfull,
    });
  } catch (error) {
    console.error("Error obteniendo perfil:", error.message);
    res.status(500).json({ error: "Error al obtener el perfil del jugador" });
  }
});

// 📊 Estadísticas de CS2 + horas corregidas
app.get("/api/stats", async (req, res) => {
  try {
    const statsUrl = `https://api.steampowered.com/ISteamUserStats/GetUserStatsForGame/v2/?appid=${cs2AppID}&key=${steamAPIKey}&steamid=${steamID}`;
    const hoursUrl = `https://api.steampowered.com/IPlayerService/GetRecentlyPlayedGames/v1/?key=${steamAPIKey}&steamid=${steamID}`;

    // Pedir en paralelo
    const [statsRes, recentGamesRes] = await Promise.all([
      axios.get(statsUrl),
      axios.get(hoursUrl),
    ]);

    const stats = statsRes.data.playerstats.stats || [];
    const recentGames = recentGamesRes.data.response.games || [];

    // Buscar CS2 en juegos recientes (si no aparece, se usa fallback)
    const cs2 = recentGames.find((g) => g.appid === 730 || g.name?.toLowerCase().includes("counter-strike"));
    const playtimeMinutes = cs2?.playtime_forever || 0;

    // Si no aparece en recientes, pedimos OwnedGames
    let finalMinutes = playtimeMinutes;
    if (!finalMinutes) {
      const ownedRes = await axios.get(
        `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${steamAPIKey}&steamid=${steamID}&include_appinfo=true`
      );
      const ownedGames = ownedRes.data.response.games || [];
      const ownedCS2 = ownedGames.find((g) => g.appid === 730);
      finalMinutes = ownedCS2?.playtime_forever || 0;
    }

    const playtimeHours = (finalMinutes / 60).toFixed(1);

    // 📈 Stats principales
    const totalKills = stats.find((s) => s.name === "total_kills")?.value || 0;
    const totalHeadshots = stats.find((s) => s.name === "total_kills_headshot")?.value || 0;
    const totalDeaths = stats.find((s) => s.name === "total_deaths")?.value || 0;
    const totalWins = stats.find((s) => s.name === "total_wins")?.value || 0;
    const kdRatio = (totalKills / (totalDeaths || 1)).toFixed(2);

    res.json({
      totalKills,
      totalHeadshots,
      totalDeaths,
      totalWins,
      kdRatio,
      hoursPlayed: playtimeHours,
    });
  } catch (error) {
    console.error("Error obteniendo estadísticas:", error.message);
    res.status(500).json({ error: "Error al obtener las estadísticas de Steam" });
  }
});

// 🚀 Iniciar servidor
app.listen(PORT, () => {
  console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
});
