const Discord = require('discord.js');
const { MessageActionRow, MessageButton } = require('discord.js');

module.exports = {
    name: "convertshop",
    aliases: ["cshop", "celestialshop"],
    description: "Shop spécial — achats avec des Pièces Célestes uniquement",
    category: "coin",
    usage: ["convertshop"],
    run: async (client, message, args, color, prefix, footer) => {
        const guildId   = message.guild.id;
        const userId    = message.author.id;
        const items     = client.db.get(`convertshop_items_${guildId}`) || [];

        const celestialEmoji = client.db.get(`celestial_emoji_${guildId}`) || '<:emoji_283:1515365679698673857>';
        const celestialName  = client.db.get(`celestial_name_${guildId}`)  || 'Pièce Céleste';
        const userCelestial  = client.db.get(`coin_celestial_${userId}_${guildId}`) || 0;

        if (items.length === 0) {
            return message.reply(`Le ${celestialName} Shop est vide. Ajoutez des items avec \`${prefix}items addc\`.`);
        }

        const pages = [];
        for (let i = 0; i < items.length; i += 5) pages.push(items.slice(i, i + 5));
        let page = 0;

        const buildEmbed = (p) => new Discord.MessageEmbed()
            .setTitle(`${celestialEmoji} ${celestialName} Shop`)
            .setColor('#FFD700')
            .setDescription(`Votre solde : **${userCelestial} ${celestialEmoji}**\n\n${pages[p].map((item, i) => `**${p * 5 + i + 1}.** ${item.name} — ${item.price} ${celestialEmoji}\n${item.description || ''}`).join('\n\n')}`)
            .setFooter(`Page ${p + 1}/${pages.length} | ${footer}`);

        const buildRow = (p) => {
            const buttons = [];
            if (p > 0) buttons.push(new MessageButton().setCustomId('cshop_prev').setLabel('◀').setStyle('SECONDARY'));
            pages[p].forEach((item, i) => buttons.push(new MessageButton().setCustomId(`cshop_buy_${p * 5 + i}`).setLabel(`Acheter #${p * 5 + i + 1}`).setStyle('PRIMARY')));
            if (p < pages.length - 1) buttons.push(new MessageButton().setCustomId('cshop_next').setLabel('▶').setStyle('SECONDARY'));
            const rows = [];
            for (let i = 0; i < buttons.length; i += 5) rows.push(new MessageActionRow().addComponents(buttons.slice(i, i + 5)));
            return rows;
        };

        const msg = await message.channel.send({ embeds: [buildEmbed(page)], components: buildRow(page) });
        const col = msg.createMessageComponentCollector({ time: 120000 });

        col.on('collect', async i => {
            if (i.user.id !== userId) return i.reply({ content: 'Ce shop ne vous appartient pas.', ephemeral: true });
            if (i.customId === 'cshop_prev') { page--; return i.update({ embeds: [buildEmbed(page)], components: buildRow(page) }); }
            if (i.customId === 'cshop_next') { page++; return i.update({ embeds: [buildEmbed(page)], components: buildRow(page) }); }
            if (i.customId.startsWith('cshop_buy_')) {
                const idx  = parseInt(i.customId.split('_')[2]);
                const item = items[idx];
                if (!item) return i.reply({ content: 'Item introuvable.', ephemeral: true });
                const current = client.db.get(`coin_celestial_${userId}_${guildId}`) || 0;
                if (current < item.price) return i.reply({ content: `❌ Pas assez de ${celestialEmoji}. Il vous faut **${item.price}** et vous en avez **${current}**.`, ephemeral: true });
                client.db.subtract(`coin_celestial_${userId}_${guildId}`, item.price);
                const coinChs = client.db.get(`coin_channels_${guildId}`) || [];
                if (coinChs.length > 0) {
                    const ch = message.guild.channels.cache.get(coinChs[0]);
                    if (ch) ch.send({ embeds: [new Discord.MessageEmbed()
                        .setColor('#F1C40F').setFooter(footer).setTimestamp()
                        .setDescription(`🛒 ${i.user} a acheté **${item.name}** pour **${item.price} ${celestialEmoji}**.\n📩 Ouvrez un ticket pour récupérer votre item !`)
                    ]});
                }
                return i.reply({ embeds: [new Discord.MessageEmbed()
                    .setColor('#F1C40F').setFooter(footer)
                    .setDescription(`✅ Achat de **${item.name}** confirmé ! (-${item.price} ${celestialEmoji})\n\n📩 **Ouvrez un ticket pour récupérer votre item !**`)
                ], ephemeral: true });
            }
        });
        col.on('end', () => msg.edit({ components: [] }).catch(() => {}));
    }
};
