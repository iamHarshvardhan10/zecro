import { listPlans } from '../services/plan.service.js'
import { serializePlan } from '../utils/serializers.js'

export const getPlans = async (req, res) => {
  const plans = await listPlans()
  res.json({ plans: plans.map(serializePlan) })
}
