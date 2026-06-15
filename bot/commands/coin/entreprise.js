const Discord = require('discord.js');
const { MessageActionRow, MessageButton } = require('discord.js');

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

        const employees = client.db.get(`ent_employees_${guildId}`) || [
            { name: 'Stagiaire', salary: 10,  gain: 5,   duration: 7  },
            { name: 'Employé',   salary: 30,  gain: 20,  duration: 14 },
            { name: 'Manager',   salary: 80,  gain: 60,  duration: 30 },
            { name: 'Directeur', salary: 200, gain: 180, duration: 60 },
            { name: 'PDG',       salary: 500, gain: 500, duration: 90 },
        ];

        const now = Date.now();
        const lastCollect  = ent.lastCollect || ent.createdAt || now;
        const hoursElapsed = Math.floor((now - lastCollect) / 3600000);
        let gainedCoins = 0, totalSalary = 0;
        const activeEmployees = (ent.hiredEmployees || []).filter(e => e.hiredAt && (now - e.hiredAt) < (e.duration || 14) * 86400000);
        for (const emp of activeEmployees) { gainedCoins += (emp.gain || 0) * hoursElapsed; totalSalary += emp.salary || 0; }

        const coffreConfig = client.db.get(`ent_coffre_config_${guildId}`) || [
            { rank: 1, capacity: 5000,   price: 0     },
            { rank: 2, capacity: 20000,  price: 2000  },
            { rank: 3, capacity: 100000, price: 10000 },
        ];
        const currentCoffreRank = ent.coffreRank || 1;
        const coffreData = coffreConfig.find(c => c.rank === currentCoffreRank) || coffreConfig[0];
        const maxCapacity = coffreData.capacity;

        if (gainedCoins > 0) {
            ent.coffre     = Math.min((ent.coffre || 0) + gainedCoins, maxCapacity);
            ent.lastCollect = now;
            client.db.set(`ent_${userId}_${guildId}`, ent);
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
            .addField('💰 Coffre', `${coffre} / ${maxCapacity} ${coinEmoji} (Coffre Rank ${currentCoffreRank})`, false)
            .addField('📊 Dépenses', `Salaires totaux : -${totalSalary}/j`, true)
            .addField('⏱️ Gains',    `+${activeEmployees.reduce((a, e) => a + (e.gain||0), 0)}/h`, true)
            .addField(`👥 Employés (${activeEmployees.length})`, empLines, false);

        const row = new MessageActionRow().addComponents(
            new MessageButton().setCustomId('ent_guide').setLabel('📖 Guide').setStyle('SECONDARY'),
            new MessageButton().setCustomId('ent_coffre').setLabel('🏦 Coffre').setStyle('PRIMARY'),
            new MessageButton().setCustomId('ent_delete').setLabel('🗑️ Fermer l\'entreprise').setStyle('DANGER'),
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
                        `**Comment ça marche :**\n• Achetez des employés avec \`${prefix}recruter\`\n• Chaque employé génère des ${coinEmoji}/heure\n• Les gains s'accumulent dans votre coffre\n• Retirez l'argent via Coffre\n• Les employés ont une durée de vie (jours)\n\n` +
                        `**Limites :**\n• Capacité coffre limitée — améliorez-le !\n• Des impôts sont prélevés périodiquement\n\n` +
                        `**Commandes :** \`${prefix}recruter\` | \`${prefix}licencier\` | \`${prefix}entreprise\``
                    )
                ], ephemeral: true });
            }

            if (i.customId === 'ent_coffre') {
                const updatedEnt = client.db.get(`ent_${userId}_${guildId}`);
                return i.update({ embeds: [new Discord.MessageEmbed()
                    .setTitle(`🏦 Coffre — ${updatedEnt.name || 'Entreprise'}`)
                    .setColor('#F1C40F').setFooter(footer)
                    .setDescription(`**Coffre Rank ${updatedEnt.coffreRank || 1}**\n${updatedEnt.coffre || 0} / ${maxCapacity} ${coinEmoji}\n\nUtilisez le bouton ci-dessous pour retirer de l'argent.`)
                ], components: [new MessageActionRow().addComponents(
                    new MessageButton().setCustomId('ent_withdraw').setLabel('💸 Retirer').setStyle('SUCCESS'),
                    new MessageButton().setCustomId('ent_upgrade_coffre').setLabel('⬆️ Améliorer le coffre').setStyle('PRIMARY'),
                )] });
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
                if (!nextCoffre) return i.reply({ content: 'Vous avez déjà le meilleur coffre !', ephemeral: true });
                const hand = client.db.get(`coin_hand_${userId}_${guildId}`) || 0;
                if (hand < nextCoffre.price) return i.reply({ content: `Pas assez de ${coinEmoji}. Il faut **${nextCoffre.price} ${coinEmoji}** en main.`, ephemeral: true });
                client.db.subtract(`coin_hand_${userId}_${guildId}`, nextCoffre.price);
                updatedEnt.coffreRank = nextRank;
                client.db.set(`ent_${userId}_${guildId}`, updatedEnt);
                return i.reply({ content: `✅ Coffre amélioré au Rank **${nextRank}** (capacité: ${nextCoffre.capacity} ${coinEmoji}) !`, ephemeral: true });
            }

            if (i.customId === 'ent_delete') {
                return i.update({ embeds: [new Discord.MessageEmbed().setColor('#ED4245').setDescription('⚠️ Fermer votre entreprise supprime toutes les données. Confirmer ?')], components: [new MessageActionRow().addComponents(
                    new MessageButton().setCustomId('ent_confirm_delete').setLabel('✅ Confirmer').setStyle('DANGER'),
                    new MessageButton().setCustomId('ent_cancel_delete').setLabel('❌ Annuler').setStyle('SECONDARY'),
                )] });
            }
            if (i.customId === 'ent_confirm_delete') {
                client.db.delete(`ent_${userId}_${guildId}`);
                return i.update({ embeds: [new Discord.MessageEmbed().setColor('#F1C40F').setDescription('✅ Entreprise fermée.')], components: [] });
            }
            if (i.customId === 'ent_cancel_delete') {
                return i.update({ embeds: [embed], components: [row] });
            }
        });
        col.on('end', () => { msg.edit({ components: [] }).catch(() => {}); });
    }
};
