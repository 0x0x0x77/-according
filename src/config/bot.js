// ─── FILE: src/commands/utility/statusrole.js ───────────────────────────────
// Slash command: /statusrole add | remove | list
// Manages botConfig.statusRoles.rules at runtime (in-memory).
// Wire saveRules() to your DB if you want rules to survive restarts.
// Requires Manage Roles on the invoking member.

import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} from 'discord.js';
import { botConfig, getColor } from '../../config/botConfig.js';
import { logger } from '../../utils/logger.js';

// ── Persistence stub ──────────────────────────────────────────────────────────
// Replace with your DB write to persist rules across restarts.
async function saveRules(_rules) {
  // e.g. await db.query(
  //   'UPDATE guild_config SET status_roles = $1 WHERE guild_id = $2',
  //   [JSON.stringify(_rules), guildId]
  // );
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function rulesForGuild(guildId) {
  return (botConfig.statusRoles.rules ?? []).filter(
    (r) => !r.guildId || r.guildId === guildId,
  );
}

// ── Command definition ────────────────────────────────────────────────────────
export default {
  category: 'utility',

  data: new SlashCommandBuilder()
    .setName('statusrole')
    .setDescription('Manage status-based auto-roles.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)

    // /statusrole add <substring> <role>
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Grant a role when a member reps a string in their status.')
        .addStringOption((opt) =>
          opt
            .setName('substring')
            .setDescription('Text to match inside the custom status (e.g. /according)')
            .setRequired(true),
        )
        .addRoleOption((opt) =>
          opt
            .setName('role')
            .setDescription('Role to assign when the status matches.')
            .setRequired(true),
        ),
    )

    // /statusrole remove <substring> <role>
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Delete a status-role rule.')
        .addStringOption((opt) =>
          opt
            .setName('substring')
            .setDescription('The substring of the rule to delete.')
            .setRequired(true),
        )
        .addRoleOption((opt) =>
          opt
            .setName('role')
            .setDescription('The role of the rule to delete.')
            .setRequired(true),
        ),
    )

    // /statusrole list
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('List all active status-role rules for this server.'),
    ),

  async execute(interaction) {
    const sub     = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    // ── ADD ──────────────────────────────────────────────────────────────────
    if (sub === 'add') {
      const substring = interaction.options.getString('substring', true).trim();
      const role      = interaction.options.getRole('role', true);

      // Duplicate guard.
      const exists = botConfig.statusRoles.rules.some(
        (r) =>
          r.guildId === guildId &&
          r.substring.toLowerCase() === substring.toLowerCase() &&
          r.roleId === role.id,
      );
      if (exists) {
        return interaction.reply({
          content: `A rule for \`${substring}\` → <@&${role.id}> already exists.`,
          flags: 64,
        });
      }

      botConfig.statusRoles.rules.push({ substring, roleId: role.id, guildId });
      await saveRules(botConfig.statusRoles.rules);
      logger.info(`[StatusRoles] Rule added: "${substring}" → ${role.name} (${guildId})`);

      const embed = new EmbedBuilder()
        .setColor(getColor('success'))
        .setTitle('Status Role Added')
        .setDescription(
          `Members whose custom status contains **${substring}** will receive <@&${role.id}>.`,
        )
        .setFooter({ text: botConfig.embeds.footer.text });

      return interaction.reply({ embeds: [embed], flags: 64 });
    }

    // ── REMOVE ───────────────────────────────────────────────────────────────
    if (sub === 'remove') {
      const substring = interaction.options.getString('substring', true).trim();
      const role      = interaction.options.getRole('role', true);

      const before = botConfig.statusRoles.rules.length;
      botConfig.statusRoles.rules = botConfig.statusRoles.rules.filter(
        (r) =>
          !(
            r.guildId === guildId &&
            r.substring.toLowerCase() === substring.toLowerCase() &&
            r.roleId === role.id
          ),
      );

      if (botConfig.statusRoles.rules.length === before) {
        return interaction.reply({
          content: `No matching rule found for \`${substring}\` → <@&${role.id}>.`,
          flags: 64,
        });
      }

      await saveRules(botConfig.statusRoles.rules);
      logger.info(`[StatusRoles] Rule removed: "${substring}" → ${role.name} (${guildId})`);

      return interaction.reply({
        content: `Rule removed: \`${substring}\` → <@&${role.id}>.`,
        flags: 64,
      });
    }

    // ── LIST ─────────────────────────────────────────────────────────────────
    if (sub === 'list') {
      const guildRules = rulesForGuild(guildId);

      if (!guildRules.length) {
        return interaction.reply({
          content: 'No status-role rules configured for this server.',
          flags: 64,
        });
      }

      const lines = guildRules.map(
        (r, i) => `\`${i + 1}.\` **${r.substring}** → <@&${r.roleId}>`,
      );

      const embed = new EmbedBuilder()
        .setColor(getColor('info'))
        .setTitle('Status Role Rules')
        .setDescription(lines.join('\n'))
        .setFooter({ text: botConfig.embeds.footer.text });

      return interaction.reply({ embeds: [embed], flags: 64 });
    }
  },
};
