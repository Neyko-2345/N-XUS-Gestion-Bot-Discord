const Discord = require('discord.js');
const { MessageActionRow, MessageSelectMenu } = require('discord.js');

module.exports = {
    name: "recruter",
    aliases: ["recruit", "hire"],
    description: "Emploie un travailleur dans votre entreprise",
    category: "coin",
    usage: ["recruter"],
    run: async (client, message, args, color, prefix, footer) => {
        const guildId   = message.guild.id;
        const userId    = message.author.id;
        const coinEmoji = client.db.get(`coin_emoji_${guildId}`) || '<:coin:1510618513876717709>';
        const ent = client.db.get(`ent_${userId}_${guildId}`);
        if (!ent) return message.reply(`Vous n'avez pas d'entreprise. Achetez-en une dans \`${prefix}shop\`.`);

        const employees = client.db.get(`ent_employees_${guildId}`) || [
            { id: 'stagiaire',  name: 'Stagiaire',  salary: 10,  gain: 5,   price: 100,  duration: 7  },
            { id: 'employe',    name: 'Employé',    salary: 30,  gain: 20,  price: 300,  duration: 14 },
            { id: 'manager',    name: 'Manager',    salary: 80,  gain: 60,  price: 800,  duration: 30 },
            { id: 'directeur',  name: 'Directeur',  salary: 200, gain: 180, price: 2000, duration: 60 },
            { id: 'pdg',        name: 'PDG',        salary: 500, gain: 500, price: 5000, duration: 90 },
        ];

        const hand = client.db.get(`coin_hand_${userId}_${guildId}`) || 0;

        const options = employees.map(e => ({
            label:       e.name,
            description: `Prix: ${e.price} ${coinEmoji} | +${e.gain}/h | Salaire: ${e.salary}/j | Durée: ${e.duration}j`,
            value:       e.id
        }));

        const menu = new MessageSelectMenu().setCustomId('recruit_select').setPlaceholder('Choisir un employé...').addOptions(options);
        const row  = new MessageActionRow().addComponents(menu);

        const embed = new Discord.MessageEmbed()
            .setTitle('👥 Recruter un employé')
            .setColor('#F1C40F').setFooter(footer)
            .setDescription(
                `Votre main : **${hand} ${coinEmoji}**\n\n` +
                employees.map(e => `**${e.name}** — ${e.price} ${coinEmoji}\n+${e.gain}/h | Salaire: ${e.salary}/j | Durée: ${e.duration}j`).join('\n\n')
            )
            .addField('ℹ️ Info', 'Les salaires sont prélevés automatiquement du coffre chaque 24h.', false);

        const msg = await message.channel.send({ embeds: [embed], components: [row] });
        const col = msg.createMessageComponentCollector({ time: 60000, max: 1 });

        col.on('collect', async i => {
            if (i.user.id !== userId) return i.reply({ content: 'Ce menu ne vous appartient pas.', ephemeral: true });
            const empId = i.values[0];
            const emp   = employees.find(e => e.id === empId);
            if (!emp) return i.update({ content: 'Employé introuvable.', components: [] });
            const currentHand = client.db.get(`coin_hand_${userId}_${guildId}`) || 0;
            if (currentHand < emp.price) {
                return i.update({ embeds: [new Discord.MessageEmbed().setColor('#ED4245').setDescription(`❌ Pas assez de ${coinEmoji} ! Il faut **${emp.price} ${coinEmoji}**.`)], components: [] });
            }
            client.db.subtract(`coin_hand_${userId}_${guildId}`, emp.price);
            const updatedEnt = client.db.get(`ent_${userId}_${guildId}`);
            updatedEnt.hiredEmployees = updatedEnt.hiredEmployees || [];
            updatedEnt.hiredEmployees.push({ ...emp, hiredAt: Date.now() });
            client.db.set(`ent_${userId}_${guildId}`, updatedEnt);
            await i.update({ embeds: [new Discord.MessageEmbed()
                .setColor('#F1C40F').setFooter(footer).setTimestamp()
                .setDescription(`✅ **${emp.name}** recruté pour **${emp.price} ${coinEmoji}** !\n+${emp.gain} ${coinEmoji}/h pendant ${emp.duration} jours.`)
            ], components: [] });
        });
        col.on('end', c => { if (c.size === 0) msg.edit({ components: [] }).catch(() => {}); });
    }
};
