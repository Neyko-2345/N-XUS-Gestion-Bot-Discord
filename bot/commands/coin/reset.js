const Discord = require('discord.js');
const { MessageActionRow, MessageSelectMenu, MessageButton } = require('discord.js');

module.exports = {
    name: "reset",
    aliases: ["resetpanel"],
    description: "Ouvre un panel de reset des données (owner)",
    category: "coin",
    ownerOnly: true,
    usage: ["reset [@membre]"],
    run: async (client, message, args, color, prefix, footer) => {
        const isOwner = client.staff.includes(message.author.id) || client.config.buyers.includes(message.author.id) || client.db.get(`owner_${message.author.id}`) === true;
        if (!isOwner) return message.reply(`❌ Commande réservée aux owners.`);
        const guildId = message.guild.id;

        const target = message.mentions.members.first() || message.guild.members.cache.get(args[0]);
        const isAll = args[0] === 'all' || args[0] === 'tous';

        const targetLabel = target ? `${target.user.tag}` : isAll ? 'TOUT LE SERVEUR' : null;
        if (!targetLabel) return message.reply(`Usage : \`${prefix}reset @membre\` ou \`${prefix}reset all\``);

        const options = [
            { label: '💰 Économie complète (hand + bank)', value: 'economy' },
            { label: '📊 XP seulement', value: 'xp' },
            { label: '⛏️ Mine (minerais + wagon)', value: 'mine' },
            { label: '🏢 Entreprise', value: 'entreprise' },
            { label: '⚔️ Team (quitte la team)', value: 'team' },
            { label: '🌐 Toutes les monnaies (bronze/argent/or/céleste)', value: 'currencies' },
            { label: '🔄 RESET TOTAL (comme nouveau joueur)', value: 'full' },
        ];

        const menu = new MessageSelectMenu().setCustomId('reset_select').setPlaceholder('Choisir ce à quoi réinitialiser...').addOptions(options);
        const row = new MessageActionRow().addComponents(menu);

        const embed = new Discord.MessageEmbed()
            .setTitle('🔄 Panel de Reset')
            .setColor('#ED4245').setFooter(footer)
            .setDescription(`Cible : **${targetLabel}**\n\n⚠️ Cette action est **irréversible**. Choisissez ce que vous souhaitez réinitialiser.`);

        const msg = await message.channel.send({ embeds: [embed], components: [row] });
        const col = msg.createMessageComponentCollector({ time: 60000, max: 1 });

        col.on('collect', async i => {
            if (i.user.id !== message.author.id) return i.reply({ content: 'Ce menu ne vous appartient pas.', ephemeral: true });
            const resetType = i.values[0];

            const resetUser = (userId) => {
                if (resetType === 'economy' || resetType === 'full') {
                    client.db.set(`coin_hand_${userId}_${guildId}`, 0);
                    client.db.set(`coin_bank_${userId}_${guildId}`, 0);
                }
                if (resetType === 'xp' || resetType === 'full') {
                    client.db.set(`xp_${userId}_${guildId}`, 0);
                }
                if (resetType === 'mine' || resetType === 'full') {
                    client.db.delete(`wagon_${userId}_${guildId}`);
                    client.db.set(`minerais_${userId}_${guildId}`, {});
                    client.db.set(`mine_uses_${userId}_${guildId}`, 0);
                }
                if (resetType === 'entreprise' || resetType === 'full') {
                    client.db.delete(`ent_${userId}_${guildId}`);
                }
                if (resetType === 'team' || resetType === 'full') {
                    const teams = client.db.get(`teams_${guildId}`) || [];
                    const idx = teams.findIndex(t => t.members?.includes(userId) && t.founder !== userId);
                    if (idx !== -1) {
                        teams[idx].members = teams[idx].members.filter(id => id !== userId);
                        delete teams[idx].ranks[userId];
                        client.db.set(`teams_${guildId}`, teams);
                    }
                }
                if (resetType === 'currencies' || resetType === 'full') {
                    ['currency2', 'currency3', 'currency4', 'currency5'].forEach(c => {
                        client.db.set(`${c}_${userId}_${guildId}`, 0);
                    });
                }
            };

            if (isAll) {
                const members = message.guild.members.cache;
                members.forEach(m => { if (!m.user.bot) resetUser(m.id); });
                await i.update({ embeds: [new Discord.MessageEmbed()
                    .setColor('#57F287').setFooter(footer)
                    .setDescription(`✅ **${resetType}** réinitialisé pour **tous les membres** du serveur.`)
                ], components: [] });
            } else {
                resetUser(target.id);
                await i.update({ embeds: [new Discord.MessageEmbed()
                    .setColor('#57F287').setFooter(footer)
                    .setDescription(`✅ **${resetType}** réinitialisé pour **${target.user.tag}**.`)
                ], components: [] });
            }
        });
        col.on('end', c => { if (c.size === 0) msg.edit({ components: [] }).catch(() => {}); });
    }
};
