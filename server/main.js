import { Meteor } from 'meteor/meteor';
import { Accounts } from 'meteor/accounts-base';
import { LinksCollection } from '/imports/api/links';
import './oauth2server';

async function insertLink({ title, url }) {
  await LinksCollection.insertAsync({ title, url, createdAt: new Date() });
}

Meteor.startup(async () => {
  // If the Links collection is empty, add some data.
  if (await LinksCollection.find().countAsync() === 0) {
    await insertLink({
      title: 'Do the Tutorial',
      url: 'https://react-tutorial.meteor.com/simple-todos/01-creating-app.html',
    });

    await insertLink({
      title: 'Follow the Guide',
      url: 'https://guide.meteor.com',
    });

    await insertLink({
      title: 'Read the Docs',
      url: 'https://docs.meteor.com',
    });

    await insertLink({
      title: 'Discussions',
      url: 'https://forums.meteor.com',
    });
  }

  // We publish the entire Links collection to all clients.
  // In order to be fetched in real-time to the clients
  Meteor.publish("links", function () {
    return LinksCollection.find();
  });

  // Seed a test user for the OAuth login flow.
  const testUserProfile = {
    firstName: 'Test',
    lastName: 'User',
    grafanaOrgs: [
      { org: 'org1', role: 'Admin' },
      { org: 'org2', role: 'Viewer' }
    ]
  };

  const existingTestUser = Accounts.findUserByUsername('testuser');
  if (!existingTestUser) {
    Accounts.createUser({
      username: 'testuser',
      email: 'testuser@example.com',
      password: 'testpassword',
      profile: testUserProfile
    });
  } else {
    // Ensure the profile is up to date (e.g. grafanaOrgs added after initial seed).
    Meteor.users.update(existingTestUser._id, { $set: { profile: testUserProfile } });
  }
});
