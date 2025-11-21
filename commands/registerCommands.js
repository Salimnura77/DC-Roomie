// commands/registerCommands.js
import { REST, Routes, SlashCommandBuilder } from "discord.js";
import dotenv from "dotenv";
dotenv.config();

const commands = [
  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("View top inviters"),
  new SlashCommandBuilder()
    .setName("createinvite")
    .setDescription("Create your personal invite link"),
].map(cmd => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

(async () => {
  try {
    console.log("📢 Registering slash commands...");
    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: commands }
    );
    console.log("✅ Commands registered successfully!");
  } catch (error) {
    console.error(error);
  }
})();
