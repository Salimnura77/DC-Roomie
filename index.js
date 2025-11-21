// index.js
import { Client, GatewayIntentBits, EmbedBuilder, PermissionsBitField } from "discord.js";
import mongoose from "mongoose";
import dotenv from "dotenv";
import Invite from "./models/Invite.js";

dotenv.config();

// === Discord Client Setup ===
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildMembers,
  ],
});

// === MongoDB Connection ===
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ Connected to MongoDB"))
  .catch(console.error);

// === Invite Cache ===
const invitesCache = new Map();

// === Bot Ready ===
client.once("ready", async () => {
  console.log(`🚀 ${client.user.tag} is online!`);
  for (const guild of client.guilds.cache.values()) {
    const invites = await guild.invites.fetch().catch(() => null);
    if (invites) invitesCache.set(guild.id, new Map(invites.map(inv => [inv.code, inv.uses])));
  }
});

// === Handle New Invite Creation ===
client.on("inviteCreate", invite => {
  const guildInvites = invitesCache.get(invite.guild.id) || new Map();
  guildInvites.set(invite.code, invite.uses);
  invitesCache.set(invite.guild.id, guildInvites);
});

// === Track Invites on Member Join ===
client.on("guildMemberAdd", async member => {
  const cachedInvites = invitesCache.get(member.guild.id);
  const newInvites = await member.guild.invites.fetch();

  const usedInvite = newInvites.find(inv => cachedInvites.get(inv.code) < inv.uses);
  if (!usedInvite) return;

  const inviterId = usedInvite.inviter.id;

  let inviterData = await Invite.findOne({ userId: inviterId });
  if (!inviterData) {
    inviterData = new Invite({
      userId: inviterId,
      inviteCode: usedInvite.code,
      uses: 0,
    });
  }

  inviterData.uses += 1;
  await inviterData.save();

  const guildInvites = new Map(newInvites.map(inv => [inv.code, inv.uses]));
  invitesCache.set(member.guild.id, guildInvites);

  console.log(`🎉 ${member.user.tag} joined using ${usedInvite.code} by ${usedInvite.inviter.tag}`);
});

// === Slash Commands ===
client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  // 🏆 Leaderboard Command
  if (interaction.commandName === "leaderboard") {
    const top = await Invite.find().sort({ uses: -1 }).limit(10);

    if (!top.length) {
      return interaction.reply({ content: "No invites yet!", ephemeral: true });
    }

    const rankNames = ["👑 Champion", "🥈 Pro Inviter", "🥉 Recruiter"];
    const leaderboard = top
      .map((u, i) => {
        const rank = rankNames[i] || "🎯 Inviter";
        return `**${i + 1}. ${rank}** — <@${u.userId}> with **${u.uses} invites**`;
      })
      .join("\n");

    const leaderboardEmbed = new EmbedBuilder()
      .setColor("Gold")
      .setTitle("🏆 Invite Leaderboard")
      .setDescription(leaderboard)
      .setFooter({ text: "Invite friends to climb the ranks!" });

    await interaction.reply({ embeds: [leaderboardEmbed] });
  }

  // 🔗 Create Personal Invite Command
  if (interaction.commandName === "createinvite") {
    const guild = client.guilds.cache.get("1423744998112890943"); // 👈 Replace this with your Discord Server ID
    const user = interaction.user;

    if (!guild) {
      return interaction.reply({
        content: "⚠️ Unable to find your community server. Please update YOUR_GUILD_ID.",
        ephemeral: true,
      });
    }

    const existing = await Invite.findOne({ userId: user.id });
    if (existing && existing.inviteCode) {
      return interaction.reply({
        content: `🔗 You already have your personal invite:\n👉 https://discord.gg/${existing.inviteCode}`,
        ephemeral: true,
      });
    }

    // ✅ Find a channel where the bot can create invites
    const targetChannel =
      guild.systemChannel ||
      guild.channels.cache.find(
        ch =>
          ch.isTextBased() &&
          ch.permissionsFor(guild.members.me).has(PermissionsBitField.Flags.CreateInstantInvite)
      );

    if (!targetChannel) {
      return interaction.reply({
        content: "⚠️ I couldn't find a text channel where I can create invites. Please check my permissions.",
        ephemeral: true,
      });
    }

    // ✅ Create Invite
    const invite = await targetChannel.createInvite({
      maxAge: 0,
      maxUses: 0,
      unique: true,
      reason: `Personal invite for ${user.tag}`,
    });

    let inviterData = await Invite.findOne({ userId: user.id });
    if (!inviterData) {
      inviterData = new Invite({
        userId: user.id,
        inviteCode: invite.code,
        uses: 0,
      });
    } else {
      inviterData.inviteCode = invite.code;
    }

    await inviterData.save();

    const guildInvites = invitesCache.get(guild.id) || new Map();
    guildInvites.set(invite.code, invite.uses);
    invitesCache.set(guild.id, guildInvites);

    await interaction.reply({
      content: `✅ Your personal invite link:\n👉 https://discord.gg/${invite.code}\nStart inviting your friends now!`,
      ephemeral: true,
    });

    console.log(`🎟️ Created invite for ${user.tag}: ${invite.code}`);
  }
});

// === Login Bot ===
client.login(process.env.TOKEN);
