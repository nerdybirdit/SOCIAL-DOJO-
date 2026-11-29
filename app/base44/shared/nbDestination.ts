import { asArray } from './nbCore.ts';

export async function validateDestination(sr, post) {
  const ids = [...new Set(post.publish_channel_ids || [])];
  const brand = post.brand_id ? await sr.entities.BrandSettings.get(post.brand_id).catch(() => null) : null;
  if (post.brand_id && !brand) throw new Error('The selected company profile no longer exists. Choose another profile.');
  if (!ids.length) {
    if (post.publish_provider) throw new Error('Choose a publishing account for this post.');
    return;
  }
  if (!brand) throw new Error('Choose the company profile for this publishing account.');
  if (!['zernio', 'buffer'].includes(post.publish_provider)) throw new Error('Choose a valid publishing account.');
  const channels = asArray(await sr.entities.SocialChannel.filter({ provider: post.publish_provider }));
  for (const id of ids) {
    const channel = channels.find((item) => item.external_id === id);
    if (!channel) throw new Error('A selected publishing account is disconnected. Choose another account.');
    if (!brand.channel_keys?.includes(`${channel.provider}:${id}`)) {
      throw new Error('This publishing account is not linked to the selected company. Update Brand Settings or choose another account.');
    }
    if (channel.platform !== post.platform) throw new Error('The publishing account must match the post platform.');
  }
}
