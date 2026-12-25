import prisma from '../libs/prisma.js'
import { publish } from './connectRealtime.js'

// App updates: other modules tell Connect when something happens (a deal is won, a payment comes
// in…) and Zecroo posts it to the channel chosen in Settings → Integrations → Zecroo Connect, if that
// kind of update is switched on there. Never throws: a chat problem must not break the action.
//
//   postAppUpdate(organizationId, 'deal_won', { title: 'Deal won', text: 'Asha won Website redesign (₹2,40,000)', href: '/dashboard/crm' })

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
export const inr = (n) => rupees.format(Number(n) || 0)

export const postAppUpdate = async (organizationId, event, { title, text, href }) => {
  try {
    const settings = await prisma.chatSettings.findUnique({ where: { organizationId } })
    // No row yet means the defaults, which have no updates channel: nothing to do.
    if (!settings?.enabled || !settings.updatesChannelId || !settings.updateEvents.includes(event)) return
    const channel = await prisma.chatChannel.findFirst({
      where: { id: settings.updatesChannelId, organizationId, archivedAt: null },
      select: { id: true, members: { select: { userId: true } } },
    })
    if (!channel) return
    const message = await prisma.chatMessage.create({
      data: { organizationId, channelId: channel.id, userId: null, kind: 'app', body: text.slice(0, 1000), meta: { event, title, href } },
    })
    await prisma.chatChannel.update({ where: { id: channel.id }, data: { lastMessageAt: message.createdAt } })
    publish(
      channel.members.map((m) => m.userId),
      {
        type: 'message.created',
        message: {
          id: message.id,
          channelId: channel.id,
          parentId: null,
          user: null,
          body: message.body,
          kind: 'app',
          mentions: [],
          mentionsAll: false,
          alsoInChannel: false,
          replyCount: 0,
          lastReplyAt: null,
          replyUserIds: [],
          meta: message.meta,
          editedAt: null,
          deletedAt: null,
          pinnedAt: null,
          pinnedBy: null,
          createdAt: message.createdAt,
          reactions: [],
          attachments: [],
        },
      },
    )
  } catch (err) {
    console.error(`[connect] app update "${event}" failed:`, err.message)
  }
}
