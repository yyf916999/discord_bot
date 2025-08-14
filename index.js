const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const cron = require('node-cron');
const fs = require('fs');
require('dotenv').config();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// --- DATABASE HELPERS ---
const DB_PATH = './db.json';

function loadDb() {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function saveDb(data) {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// --- POLL CREATION LOGIC ---
async function createPoll(channel, question, options) {
    const db = loadDb();

    // Archive the old poll if it exists
    if (db.currentPoll && db.currentPoll.question) {
        db.pastPolls.push(db.currentPoll);
    }
    
    const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(question)
        .setDescription('Vote by clicking one of the buttons below!')
        .setTimestamp();

    const buttons = options.map((option, index) =>
        new ButtonBuilder()
            .setCustomId(`poll-option-${index}`)
            .setLabel(option)
            .setStyle(ButtonStyle.Primary)
    );

    const row = new ActionRowBuilder().addComponents(buttons);
    
    const pollMessage = await channel.send({ embeds: [embed], components: [row] });

    // Save the new poll info to our database
    db.currentPoll = {
        messageId: pollMessage.id,
        question: question,
        options: options.map(opt => ({ name: opt, votes: 0 })),
        voters: {} // Store who has voted: { userId: optionIndex }
    };
    saveDb(db);
    console.log(`Created new poll: "${question}"`);
}

// --- DISPLAY RESULTS LOGIC ---
function generateResultsEmbed(pollData) {
    const totalVotes = Object.keys(pollData.voters).length;

    const description = pollData.options.map((option, index) => {
        const percentage = totalVotes === 0 ? 0 : ((option.votes / totalVotes) * 100).toFixed(1);
        return `**${option.name}**: ${option.votes} vote(s) (${percentage}%)`;
    }).join('\n\n');

    return new EmbedBuilder()
        .setColor('#2ECC71')
        .setTitle(`Results for: ${pollData.question}`)
        .setDescription(description)
        .setFooter({ text: `Total Votes: ${totalVotes}` });
}

// --- BOT READY EVENT ---
client.once('ready', () => {
    console.log(`Logged in as ${client.user.tag}!`);

    // Schedule the daily poll. This runs at 9:00 AM server time.
    // Format is: 'minute hour * * day-of-week'
    cron.schedule('0 9 * * *', async () => {
        const channel = client.channels.cache.get(process.env.POLL_CHANNEL_ID);
        if (!channel) {
            return console.error("Poll channel not found!");
        }

        const db = loadDb();
        // Post results of the previous day's poll
        if (db.currentPoll && db.currentPoll.question) {
             const resultsEmbed = generateResultsEmbed(db.currentPoll);
             await channel.send({ content: "Here are yesterday's poll results!", embeds: [resultsEmbed] });
        }

        // Post a new daily poll
        const dailyQuestion = "What's your favorite meal of the day?";
        const dailyOptions = ["Breakfast", "Lunch", "Dinner", "Snack"];
        await createPoll(channel, dailyQuestion, dailyOptions);
        
    }, {
        scheduled: true,
        timezone: "America/Los_Angeles" // Change to your server's timezone
    });
});

// --- INTERACTION HANDLING ---
client.on('interactionCreate', async interaction => {
    if (interaction.isChatInputCommand()) {
        const { commandName } = interaction;
        
        if (commandName === 'poll') {
            const question = interaction.options.getString('question');
            const options = [
                interaction.options.getString('opt1'),
                interaction.options.getString('opt2'),
                interaction.options.getString('opt3'),
                interaction.options.getString('opt4'),
                interaction.options.getString('opt5'),
            ].filter(opt => opt !== null); // Filter out null options

            if (options.length < 2) {
                return interaction.reply({ content: 'You need at least 2 options for a poll.', ephemeral: true });
            }

            await createPoll(interaction.channel, question, options);
            await interaction.reply({ content: 'Poll created!', ephemeral: true });
        } else if (commandName === 'results') {
            const db = loadDb();
            if (!db.currentPoll || !db.currentPoll.question) {
                return interaction.reply({ content: 'There is no active poll.', ephemeral: true });
            }
            const resultsEmbed = generateResultsEmbed(db.currentPoll);
            await interaction.reply({ embeds: [resultsEmbed] });
        }
    } else if (interaction.isButton()) {
        const { customId } = interaction;
        if (customId.startsWith('poll-option-')) {
            const db = loadDb();
            const poll = db.currentPoll;
            const userId = interaction.user.id;
            const selectedOptionIndex = parseInt(customId.split('-')[2]);
            
            // Check if user has already voted
            if (poll.voters.hasOwnProperty(userId)) {
                const previousVoteIndex = poll.voters[userId];
                // If they are clicking the same button, do nothing. If different, change vote.
                if (previousVoteIndex === selectedOptionIndex) {
                    return interaction.reply({ content: "You've already voted for this option.", ephemeral: true });
                }
                // Remove their previous vote
                poll.options[previousVoteIndex].votes--;
            }
            
            // Add their new vote
            poll.options[selectedOptionIndex].votes++;
            poll.voters[userId] = selectedOptionIndex;

            saveDb(db);

            await interaction.reply({ content: `You voted for: **${poll.options[selectedOptionIndex].name}**`, ephemeral: true });
        }
    }
});

client.login(process.env.DISCORD_TOKEN);