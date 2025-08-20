const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } = require('discord.js');
const { token, adminId } = require('./config.json');
const { initializeDatabase, getDb } = require('./db.js');

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });

// In-memory storage for the current poll
let currentPoll = {
    messageId: null,
    predictedNumber: null,
    votes: new Map() // Stores { userId: 'above'/'under' }
};

client.once('ready', async () => {
    try {
        await initializeDatabase();
        console.log(`Ready! Logged in as ${client.user.tag}`);
    } catch (error) {
        console.error('Failed to initialize database:', error);
        process.exit(1);
    }
});

client.on('interactionCreate', async interaction => {
    if (interaction.isCommand()) {
        handleCommand(interaction);
    } else if (interaction.isButton()) {
        handleButton(interaction);
    }
});

// Command Handler
async function handleCommand(interaction) {
    const { commandName } = interaction;
    const db = getDb();

    if (commandName === 'lunch_time') {
        const historicalData = await db.all('SELECT number FROM historical_numbers ORDER BY date DESC LIMIT 5');
    const numbers = historicalData.map(row => row.number);

    // --- START: MODIFIED LOGIC ---

    let baseNumber;
    if (numbers.length > 0) {
        const sum = numbers.reduce((a, b) => a + b, 0);
        baseNumber = Math.floor(sum / numbers.length);
    } else {
        // If no historical data, start with a random number in the middle of the range
        baseNumber = Math.floor(Math.random() * (800 - 200 + 1)) + 200;
    }

    // 🎲 Define the maximum random amount to add or subtract
    const variance = 50; // Adjust this value to increase/decrease randomness

    // Calculate a random offset between -variance and +variance
    const offset = Math.floor(Math.random() * (variance * 2 + 1)) - variance;

    // Apply the offset to the base number
    let predictedNumber = baseNumber + offset;

    // Ensure the number stays within the 100-999 range
    predictedNumber = Math.max(100, Math.min(999, predictedNumber));

    // --- END: MODIFIED LOGIC ---

    await db.run('INSERT INTO poll_stats (total_polls) VALUES (1) ON CONFLICT DO UPDATE SET total_polls = total_polls + 1');
    
    currentPoll = {
        messageId: null,
        predictedNumber: predictedNumber,
        votes: new Map()
    };

    const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle('📈 Daily Number Poll 📉')
        .setDescription(`Today's predicted number is **${predictedNumber}**. Will the actual number be above or under?`)
        .setFooter({ text: 'You can only vote once!' });

    const buttons = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder().setCustomId('above').setLabel('Above').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId('under').setLabel('Under').setStyle(ButtonStyle.Danger)
        );

    const pollMessage = await interaction.reply({ embeds: [embed], components: [buttons], fetchReply: true });
    currentPoll.messageId = pollMessage.id;
    
    }

    if (commandName === 'result') {
        if (interaction.user.id !== adminId) {
            return interaction.reply({ content: 'You do not have permission to use this command.', ephemeral: true });
        }
        if (!currentPoll.messageId) {
            return interaction.reply({ content: 'There is no active poll to resolve.', ephemeral: true });
        }

        const actualNumber = parseInt(interaction.options.getString('actual_number'));
        if (isNaN(actualNumber) || actualNumber < 100 || actualNumber > 999) {
            return interaction.reply({ content: 'Please provide a valid number between 100 and 999.', ephemeral: true });
        }

        const winners = [];
        const correctGuess = actualNumber > currentPoll.predictedNumber ? 'above' : 'under';

        for (const [userId, vote] of currentPoll.votes.entries()) {
            if (vote === correctGuess) {
                winners.push(userId);
                // Update score in DB
                const user = await client.users.fetch(userId);
                await db.run(
                    'INSERT INTO user_scores (user_id, username, score) VALUES (?, ?, 1) ON CONFLICT(user_id) DO UPDATE SET score = score + 1, username = ?',
                    [userId, user.username, user.username]
                );
            }
        }
        
        // Save the actual number to the database
        await db.run('INSERT INTO historical_numbers (number, date) VALUES (?, ?)', [actualNumber, new Date().toISOString()]);

        const resultEmbed = new EmbedBuilder()
            .setColor('#f1c40f')
            .setTitle('Poll Results!')
            .setDescription(`The predicted number was **${currentPoll.predictedNumber}**.\nThe actual number was **${actualNumber}**!`)
            .addFields({ name: '🏆 Winners', value: winners.length > 0 ? winners.map(id => `<@${id}>`).join('\n') : 'No winners this time!' });
        
        await interaction.reply({ embeds: [resultEmbed] });

        // Reset the poll
        currentPoll = { messageId: null, predictedNumber: null, votes: new Map() };
    }

    if (commandName === 'score') {
        const userRow = await db.get('SELECT score FROM user_scores WHERE user_id = ?', [interaction.user.id]);
        const score = userRow ? userRow.score : 0;
        await interaction.reply({ content: `Your current score is: **${score}**`, ephemeral: true });
    }

    if (commandName === 'leaderboard') {
        const topScores = await db.all('SELECT username, score FROM user_scores ORDER BY score DESC LIMIT 10');
        
        const embed = new EmbedBuilder()
            .setColor('#e91e63')
            .setTitle('🏆 Leaderboard 🏆');

        if (topScores.length === 0) {
            embed.setDescription('No scores recorded yet!');
        } else {
            const leaderboardText = topScores.map((row, index) => `${index + 1}. **${row.username}**: ${row.score}`).join('\n');
            embed.setDescription(leaderboardText);
        }

        await interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'stats') {
        const db = getDb();
        const totalPollsRow = await db.get('SELECT total_polls FROM poll_stats');
        const totalPolls = totalPollsRow ? totalPollsRow.total_polls : 0;
        
        const userScores = await db.all('SELECT username, score, total_votes FROM user_scores WHERE total_votes > 0 ORDER BY score DESC LIMIT 10');
    
        const embed = new EmbedBuilder()
            .setColor('#8e44ad')
            .setTitle('📊 Poll Statistics')
            .setDescription(`Total polls created: **${totalPolls}**\n\n**User Accuracy**`)
            .setFooter({ text: 'Percentage is calculated from votes cast.' });
    
        if (userScores.length === 0) {
            embed.setDescription(`Total polls created: **${totalPolls}**\n\nNo votes have been cast yet!`);
        } else {
            const statsText = userScores.map((row, index) => {
                const percentage = ((row.score / row.total_votes) * 100).toFixed(2);
                return `${index + 1}. **${row.username}**: ${percentage}% correct (${row.score}/${row.total_votes} votes)`;
            }).join('\n');
            embed.setDescription(embed.data.description + '\n' + statsText);
        }
        await interaction.reply({ embeds: [embed] });
    }
}

// Button Handler
async function handleButton(interaction) {
    if (interaction.message.id !== currentPoll.messageId) return;

    const userId = interaction.user.id;
    const vote = interaction.customId; // 'above' or 'under'

    if (currentPoll.votes.has(userId)) {
        return interaction.reply({ content: 'You have already voted!', ephemeral: true });
    }

    currentPoll.votes.set(userId, vote);
    await interaction.reply({ content: `You voted for **${vote}**. Good luck!`, ephemeral: true });

    const db = getDb();
    const user = await client.users.fetch(userId);
    await db.run(
        'INSERT INTO user_scores (user_id, username, total_votes) VALUES (?, ?, 1) ON CONFLICT(user_id) DO UPDATE SET total_votes = total_votes + 1, username = ?',
        [userId, user.username, user.username]
    );
}

client.login(token);