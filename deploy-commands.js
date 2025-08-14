const { REST, Routes, SlashCommandBuilder } = require('discord.js');
require('dotenv').config();

const commands = [
    new SlashCommandBuilder()
        .setName('poll')
        .setDescription('Creates a new poll.')
        .addStringOption(option =>
            option.setName('question')
                .setDescription('The question for the poll.')
                .setRequired(true))
        .addStringOption(option => option.setName('opt1').setDescription('Option 1').setRequired(true))
        .addStringOption(option => option.setName('opt2').setDescription('Option 2').setRequired(true))
        .addStringOption(option => option.setName('opt3').setDescription('Option 3'))
        .addStringOption(option => option.setName('opt4').setDescription('Option 4'))
        .addStringOption(option => option.setName('opt5').setDescription('Option 5')),
    new SlashCommandBuilder()
        .setName('results')
        .setDescription('Shows the results of the current poll.'),
]
    .map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
    try {
        console.log('Started refreshing application (/) commands.');
        await rest.put(
            Routes.applicationCommands(process.env.CLIENT_ID), // If deploying globally
            // If deploying to a specific guild for testing:
            // Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
            { body: commands },
        );
        console.log('Successfully reloaded application (/) commands.');
    } catch (error) {
        console.error(error);
    }
})();