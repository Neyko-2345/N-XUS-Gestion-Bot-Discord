const Discord = require('discord.js');
const { MessageActionRow, MessageButton } = require('discord.js');

const DEFAULT_COFFRE_LEVELS = [
    { rank: 1, capacity: 5000,   price: 0,     image: null },
    { rank: 2, capacity: 7500,   price: 1000,  image: null },
    { rank: 3, capacity: 10000,  price: 2500,  image: null },
    { rank: 4, capacity: 25000,  price: 5000,  image: null },
    { rank: 5, capacity: 50000,  price: 10000, image: null },
    { rank: 6, capacity: 200000, price: 20000, image: null },
];

module.exports = {
    name: "entreprise",
    aliases: ["company", "ent"],
    description: "Affiche votre entreprise, son coffre et ses employés",
    category: "coin",
    usage: ["entreprise"],
    run: async (client, message, args, color, prefix, footer) => {
        const guildId   = message.guild.id;
        const userId    = message.author.id;
        const coinEmoji = client.db.get(`coin_emoji_${guildId}`) || '<:coin:1510618513876717709>';
        const ent = client.db.get(`ent_${userId}_${guildId}`);
        if (!ent) return message.reply(`Vous n'avez pas d'entreprise. Achetez-en une dans \`${prefix}shop\`.`);

        const defaultEmployees = [
            { name: 'Stagiaire', salary: 100,  gain: 50,   duration: 3  },
            { name: 'Employé',   salary: 500,  gain: 100,  duration: 3  },
            { name: 'Manager',   salary: 1000, gain: 200,  duration: 3  },
            { name: 'Directeur', salary: 1500, gain: 700,  duration: 3  },
            { name: 'PDG',       salary: 5000, gain: 2000, duration: 3  },
        ];
        const employees = client.db.get(`ent_employees_${guildId}`) || defaultEmployees;

        const coffreConfig = client.db.get(`ent_coffre_config_${guildId}`) || DEFAULT_COFFRE_LEVELS;
        const currentCoffreRank = ent.coffreRank || 1;
        const coffreData = coffreConfig.find(c => c.rank === currentCoffreRank) || coffreConfig[0];
        const maxCapacity = coffreData.capacity;

        const now = Date.now();
        const lastCollect  = ent.lastCollect || ent.createdAt || now;
        const hoursElapsed = Math.floor((now - lastCollect) / 3600000);
        let gainedCoins = 0, totalSalary = 0;
        const activeEmployees = (ent.hiredEmployees || []).filter(e => e.hiredAt && (now - e.hiredAt) < (e.duration || 3) * 86400000);
        for (const emp of activeEmployees) { gainedCoins += (emp.gain || 0) * hoursElapsed; totalSalary += emp.salary || 0; }

        if (gainedCoins > 0) {
            const prevCoffre = ent.coffre || 0;
            const newCoffre  = Math.min(prevCoffre + gainedCoins, maxCapacity);
            ent.coffre      = newCoffre;
            ent.lastCollect = now;
            client.db.set(`ent_${userId}_${guildId}`, ent);

            // DM si le coffre est plein
            if (prevCoffre < maxCapacity && newCoffre >= maxCapacity) {
                message.author.send({ embeds: [new Discord.MessageEmbed()
                    .setTitle('🏦 Coffre plein !')
                    .setDescription(`Le coffre de votre entreprise **${ent.name || 'Mon Entreprise'}** est plein (**${maxCapacity} ${coinEmoji}**) !\nRetretirez l'argent via \`${prefix}entreprise\` → Coffre → Retirer.`)
                    .setColor('#F1C40F').setFooter(footer).setTimestamp()
                ]}).catch(() => {});
            }
        }

        const coffre   = ent.coffre || 0;
        const empLines = activeEmployees.length > 0
            ? activeEmployees.map(e => {
                const daysLeft = Math.ceil((e.duration * 86400000 - (now - e.hiredAt)) / 86400000);
                return `• **${e.name}** — +${e.gain}/h | Salaire: ${e.salary}/j | Expire: ${daysLeft}j`;
              }).join('\n')
            : `Aucun employé actif. Recrutez avec \`${prefix}recruter\`.`;

        const embed = new Discord.MessageEmbed()
            .setTitle(`🏢 ${ent.name || 'Mon Entreprise'}`)
            .setColor('#F1C40F').setFooter(footer).setTimestamp()
            .addField('💰 Coffre', `${coffre} / ${maxCapacity} ${coinEmoji} (Coffre Rank ${currentCoffreRank}/6)`, false)
            .addField('📊 Dépenses', `Salaires totaux : -${totalSalary}/j`, true)
            .addField('⏱️ Gains',    `+${activeEmployees.reduce((a, e) => a + (e.gain||0), 0)}/h`, true)
            .addField(`👥 Employés (${activeEmployees.length})`, empLines, false);

        const nextRankInfo = coffreConfig.find(c => c.rank === currentCoffreRank + 1);
        const row = new MessageActionRow().addComponents(
            new MessageButton().setCustomId('ent_guide').setLabel('📖 Guide').setStyle('SECONDARY'),
            new MessageButton().setCustomId('ent_coffre').setLabel('🏦 Coffre').setStyle('PRIMARY'),
            ...(nextRankInfo ? [new MessageButton().setCustomId('ent_upgrade_coffre').setLabel('⬆️ Améliorer le coffre').setStyle('SUCCESS')] : []),
        );

        const msg = await message.channel.send({ embeds: [embed], components: [row] });
        const col = msg.createMessageComponentCollector({ time: 120000 });

        col.on('collect', async i => {
            if (i.user.id !== userId) return i.reply({ content: 'Ce menu ne vous appartient pas.', ephemeral: true });

            if (i.customId === 'ent_guide') {
                return i.reply({ embeds: [new Discord.MessageEmbed()
                    .setTitle('📖 Guide Entreprise').setColor('#F1C40F').setFooter(footer)
                    .setDescription(
                        `**Bienvenue dans le système Entreprise !**\n\nUne entreprise génère des ${coinEmoji} automatiquement.\n\n` +
                        `**Comment ça marche :**\n• Achetez des employés avec \`${prefix}recruter\`\n• Chaque employé génère des ${coinEmoji}/heure\n• Les gains s'accumulent dans votre coffre\n• Retirez l'argent via Coffre → Retirer\n• Les employés durent **3 jours** par défaut\n\n` +
                        `**Coffre (6 niveaux) :**\n${coffreConfig.map(c => `• Rank ${c.rank} — ${c.capacity} ${coinEmoji}${c.price > 0 ? ` (${c.price} ${coinEmoji})` : ' (gratuit)'}`).join('\n')}\n\n` +
                        `**Commandes :** \`${prefix}recruter\` | \`${prefix}licencier\` | \`${prefix}entreprise\` | \`${prefix}entreprisedelete\``
                    )
                ], ephemeral: true });
            }

            if (i.customId === 'ent_coffre') {
                const updatedEnt = client.db.get(`ent_${userId}_${guildId}`);
                const curRank    = updatedEnt.coffreRank || 1;
                const curData    = coffreConfig.find(c => c.rank === curRank) || coffreConfig[0];
                const nextData   = coffreConfig.find(c => c.rank === curRank + 1);

                const coffreEmbed = new Discord.MessageEmbed()
                    .setTitle(`🏦 Coffre — ${updatedEnt.name || 'Entreprise'}`)
                    .setColor('#F1C40F').setFooter(footer)
                    .setDescription(
                        `**Coffre Rank ${curRank}/6**\n${updatedEnt.coffre || 0} / ${curData.capacity} ${coinEmoji}\n\n` +
                        (nextData ? `⬆️ Prochain niveau : Rank ${nextData.rank} — **${nextData.capacity} ${coinEmoji}** max (coût : **${nextData.price} ${coinEmoji}**)` : `✅ Coffre au niveau maximum !`)
                    );
                if (curData.image) coffreEmbed.setImage(curData.image);

                const coffreRow = new MessageActionRow().addComponents(
                    new MessageButton().setCustomId('ent_withdraw').setLabel('💸 Retirer').setStyle('SUCCESS'),
                    ...(nextData ? [new MessageButton().setCustomId('ent_upgrade_coffre').setLabel(`⬆️ Améliorer (${nextData.price} ${coinEmoji})`).setStyle('PRIMARY')] : []),
                    new MessageButton().setCustomId('ent_back').setLabel('↩ Retour').setStyle('SECONDARY'),
                );
                return i.update({ embeds: [coffreEmbed], components: [coffreRow] });
            }

            if (i.customId === 'ent_back') {
                return i.update({ embeds: [embed], components: [row] });
            }

            if (i.customId === 'ent_withdraw') {
                const modal = {
                    title: 'Retirer du coffre', custom_id: `ent_modal_withdraw_${userId}`,
                    components: [{ type: 1, components: [{
                        type: 4, custom_id: 'amount', label: 'Montant à retirer',
                        style: 1, min_length: 1, max_length: 10, required: true, placeholder: 'Ex: 1000'
                    }] }]
                };
                try { await i.showModal(modal); } catch {}
            }

            if (i.customId === 'ent_upgrade_coffre') {
                const updatedEnt = client.db.get(`ent_${userId}_${guildId}`);
                const nextRank   = (updatedEnt.coffreRank || 1) + 1;
                const nextCoffre = coffreConfig.find(c => c.rank === nextRank);
                if (!nextCoffre) return i.reply({ content: `✅ Vous avez déjà le meilleur coffre (Rank 6) !`, ephemeral: true });

                const hand = client.db.get(`coin_hand_${userId}_${guildId}`) || 0;
                if (hand < nextCoffre.price) return i.reply({ content: `❌ Il vous faut **${nextCoffre.price} ${coinEmoji}** en main (vous avez **${hand} ${coinEmoji}**).`, ephemeral: true });

                client.db.subtract(`coin_hand_${userId}_${guildId}`, nextCoffre.price);
                updatedEnt.coffreRank = nextRank;
                client.db.set(`ent_${userId}_${guildId}`, updatedEnt);

                const upgradeEmbed = new Discord.MessageEmbed()
                    .setTitle(`⬆️ Coffre amélioré — Rank ${nextRank}/6`)
                    .setDescription(`Capacité : **${nextCoffre.capacity} ${coinEmoji}**\n\n${nextRank < 6 ? `Prochain niveau : Rank ${nextRank+1} — **${(coffreConfig.find(c=>c.rank===nextRank+1)||{}).price||'?'} ${coinEmoji}**` : '✅ Niveau maximum atteint !'}`)
                    .setColor('#57F287').setFooter(footer).setTimestamp();
                if (nextCoffre.image) upgradeEmbed.setImage(nextCoffre.image);

                return i.reply({ embeds: [upgradeEmbed], ephemeral: true });
            }
        });
        col.on('end', () => { msg.edit({ components: [] }).catch(() => {}); });
    }
};
