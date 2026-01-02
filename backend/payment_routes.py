
import os
import stripe
from fastapi import APIRouter, Depends, HTTPException, Request, Header
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from database import get_db
from models import User, MinuteGrant
from auth_utils import get_current_user

router = APIRouter(prefix="/payments", tags=["payments"])

stripe.api_key = os.getenv("STRIPE_SECRET_KEY")
ENDPOINT_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET")

# Pricing Configuration (consistent with Frontend)
# Prices in cents
PRICING_PLANS = {
    "Pay As You Go": {
        "monthly": {"price": 2000, "minutes": 4 * 60}, # Example: $20 for 4 hours (based on $5/hr metric * 4 hours free trial? Wait, the button says "Try 4 Hours Free", but price says $5/hour. Let's start with a base topup amount like $20 for 4 hours?)
        # User request: "that amount of time should be automatically alotted".
        # Plan description: "Price: 5 / hour / language". Button: "Try 4 Hours Free".
        # If they pay, what are they buying? 
        # The prompt implies "Top Up". 
        # Let's assume a "Pay As You Go" purchase block is 4 hours for $20 (5*4).
        "yearly": {"price": 2000, "minutes": 4 * 60} 
    },
    "Bronze": {
        "monthly": {"price": 9900, "minutes": 25 * 60},
        "yearly": {"price": 98400, "minutes": 25 * 60 * 12} # 82 * 12 = 984
    },
    "Silver": {
        "monthly": {"price": 29900, "minutes": 100 * 60},
        "yearly": {"price": 298800, "minutes": 100 * 60 * 12} # 249 * 12 = 2988
    },
    "Gold": {
        "monthly": {"price": 49900, "minutes": 250 * 60},
        "yearly": {"price": 499200, "minutes": 250 * 60 * 12} # 416 * 12 = 4992
    }
}

class CheckoutSessionRequest(BaseModel):
    plan_name: str
    billing_cycle: str  # 'monthly' or 'yearly'
    hours: Optional[int] = None

@router.post("/create-checkout-session")
def create_checkout_session(
    checkout_req: CheckoutSessionRequest,
    current_user: User = Depends(get_current_user)
):
    print(f"Received checkout request: {checkout_req}")
    
    # Handle Dynamic Pay As You Go
    if checkout_req.plan_name == "Pay As You Go":
        if not checkout_req.hours or checkout_req.hours < 1:
             # Default to 4 hours if not specified or invalid, matching the "Try 4 Hours Free" button text which might be misleading if it's actually paid 'top up'. 
             # Logic ref: User said "prompted how many hours he wants to buy". 
             # If it comes from landing page "Try 4 Hours Free" button, maybe we just default to 4?
             # For now, let's enforce hours if it's a top-up, but user might be clicking from landing.
             # If hours are missing, we can default to 4 (the trial/base amount) or error. 
             # Let's default to 4 for safety/fallback.
             target_hours = 4
        else:
            target_hours = checkout_req.hours
            
        price_cents = target_hours * 500  # $5.00 per hour
        minutes_to_grant = target_hours * 60
        product_name = f"Pay As You Go ({target_hours} Hours)"
        
    else:
        # Standard Plans
        plan_data = PRICING_PLANS.get(checkout_req.plan_name)
        if not plan_data:
            print(f"Invalid plan name: {checkout_req.plan_name}. Available: {list(PRICING_PLANS.keys())}")
            raise HTTPException(status_code=400, detail=f"Invalid plan name: {checkout_req.plan_name}")
        
        cycle_data = plan_data.get(checkout_req.billing_cycle)
        if not cycle_data:
            print(f"Invalid billing cycle: {checkout_req.billing_cycle}")
            raise HTTPException(status_code=400, detail="Invalid billing cycle")

        price_cents = cycle_data["price"]
        minutes_to_grant = cycle_data["minutes"] 
        product_name = f"{checkout_req.plan_name} ({checkout_req.billing_cycle})"

    try:
        print(f"Creating Stripe session for {product_name} - {price_cents} cents")
        
        # Determine mode and price data structure
        mode = 'payment'
        price_data = {
            'currency': 'usd',
            'product_data': {
                'name': product_name,
            },
            'unit_amount': price_cents,
        }
        
        # If it's a standard plan (not Pay As You Go), treat as subscription
        if checkout_req.plan_name != "Pay As You Go":
            mode = 'subscription'
            price_data['recurring'] = {
                'interval': 'month' if checkout_req.billing_cycle == 'monthly' else 'year'
            }
            
        session_params = {
            'payment_method_types': ['card'],
            'line_items': [{
                'price_data': price_data,
                'quantity': 1,
            }],
            'mode': mode,
            'success_url': os.getenv("FRONTEND_URL", "http://localhost:3000") + "/dashboard",
            'cancel_url': os.getenv("FRONTEND_URL", "http://localhost:3000") + "/dashboard/topup",
            'metadata': {
                "user_id": str(current_user.id),
                "plan_name": checkout_req.plan_name, 
                "billing_cycle": checkout_req.billing_cycle,
                "minutes_to_grant": minutes_to_grant
            }
        }
        
        # For subscriptions, metadata needs to be in subscription_data to be accessible in invoice webhooks
        if mode == 'subscription':
            session_params['subscription_data'] = {
                'metadata': session_params['metadata']
            }
            
        session = stripe.checkout.Session.create(**session_params)
        return {"checkout_url": session.url}
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"Stripe Error: {e}")
        raise HTTPException(status_code=400, detail=f"Stripe Error: {str(e)}")

@router.post("/webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    print("Received Stripe Webhook request...")
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature")
    print(f"Webhook Signature: {sig_header}")

    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, ENDPOINT_SECRET
        )
        print(f"Webhook Event constructed: {event['type']}")
    except ValueError as e:
        print(f"Webhook Error: Invalid payload - {e}")
        raise HTTPException(status_code=400, detail="Invalid payload")
    except stripe.error.SignatureVerificationError as e:
        print(f"Webhook Error: Invalid signature - {e}")
        raise HTTPException(status_code=400, detail="Invalid signature")
    except Exception as e:
        print(f"Webhook Error: {e}")
        raise HTTPException(status_code=400, detail=str(e))

    # Handle the event
    if event['type'] == 'checkout.session.completed':
        session = event['data']['object']
        print(f"Processing checkout.session.completed for session {session.get('id')}")
        
        # Only process One-Time payments here (Pay As You Go)
        # For Subscriptions, we rely on invoice.payment_succeeded to avoid double granting if both fire, 
        # although checkout.session.completed usually fires for the *first* payment of a sub too.
        # BUT, invoice.payment_succeeded fires for ALL payments (first + recurring).
        # So we should probably ignore subscription-mode sessions here and handle EVERYTHING in invoice.payment_succeeded?
        # OR: checkout.session.completed handles PAYG, invoice.payment_succeeded handles SUBS.
        
        if session.get('mode') == 'subscription':
            print("Session mode is subscription. Skipping grant in checkout.session.completed. Waiting for invoice.payment_succeeded.")
            return {"status": "success"}

        # Logic for Pay As You Go (mode='payment')
        metadata = session.get("metadata", {})
        user_id = metadata.get("user_id")
        minutes_grant = int(metadata.get("minutes_to_grant", 0))
        plan_name = metadata.get("plan_name", "topup")

        print(f"Metadata: user_id={user_id}, grant={minutes_grant}, plan={plan_name}")

        if user_id and minutes_grant > 0:
            new_grant = MinuteGrant(
                user_id=user_id,
                source=f"topup_{plan_name}",
                minutes=minutes_grant,
                seconds_used=0,
            )
            db.add(new_grant)

            # Update request: store active plan on User
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                 user.current_plan = plan_name
                 db.add(user)

            db.commit()
            print(f"SUCCESS: Granted {minutes_grant} minutes to user {user_id}")
        else:
             print("WARNING: Missing user_id or minutes_grant in metadata, skipping grant.")
             
    elif event['type'] == 'invoice.payment_succeeded':
        invoice = event['data']['object']
        print(f"Processing invoice.payment_succeeded for invoice {invoice.get('id')}")
        
        # In subscriptions, the metadata we set at checkout is copied to the Subscription object.
        # The Invoice *might* have it if we set subscription_data.metadata.
        # Let's check invoice lines or subscription details.
        
        # Robust strategy: Check Invoice metadata, then Subscription metadata, then Line Item metadata
        
        metadata = invoice.get('metadata', {})
        user_id = metadata.get("user_id")
        plan_name = metadata.get("plan_name")
        minutes_grant = 0
        
        # If not in invoice metadata, try finding subscription or checking lines
        if not user_id:
             subscription_id = invoice.get('subscription')
             
             # Try to find subscription_id from lines if missing
             if not subscription_id and invoice.get('lines'):
                 for line in invoice['lines'].get('data', []):
                     # Check deep match for subscription
                     if line.get('subscription'): # Top level on line
                         subscription_id = line.get('subscription')
                         break
                     # Check nested
                     # "parent": { "subscription_item_details": { "subscription": "..." } }
                     if line.get('parent') and isinstance(line.get('parent'), dict):
                         sub_details = line.get('parent').get('subscription_item_details')
                         if sub_details and sub_details.get('subscription'):
                             subscription_id = sub_details.get('subscription')
                             break

             if subscription_id:
                try:
                    print(f"DEBUG: Retrieve Subscription {subscription_id}")
                    subscription = stripe.Subscription.retrieve(subscription_id)
                    sub_metadata = subscription.get('metadata', {})
                    if not user_id: user_id = sub_metadata.get("user_id")
                    if not plan_name: plan_name = sub_metadata.get("plan_name")
                    if "minutes_to_grant" in sub_metadata:
                         minutes_grant = int(sub_metadata.get("minutes_to_grant", 0))
                except Exception as e:
                    print(f"Error fetching subscription {subscription_id}: {e}")

        # If STILL no user_id, check line item metadata directly (Common for first invoice)
        if not user_id and invoice.get('lines'):
            print("DEBUG: Checking line items for metadata...")
            for line in invoice['lines'].get('data', []):
                line_metadata = line.get('metadata', {})
                if line_metadata.get('user_id'):
                    print(f"DEBUG: Found metadata in line item: {line_metadata}")
                    user_id = line_metadata.get('user_id')
                    plan_name = line_metadata.get('plan_name')
                    minutes_grant = int(line_metadata.get('minutes_to_grant', 0))
                    break

        if not plan_name: plan_name = "subscription"
        
        print(f"Final Processing Data: user_id={user_id}, grant={minutes_grant}, plan={plan_name}")

        if user_id and minutes_grant > 0:
            try:
                new_grant = MinuteGrant(
                    user_id=user_id,
                    source=f"subscription_renewal_{plan_name}",
                    minutes=minutes_grant,
                    seconds_used=0,
                )
                db.add(new_grant)

                # Update request: store active plan on User
                user = db.query(User).filter(User.id == user_id).first()
                if user:
                        print(f"DEBUG: Updating user {user_id} plan to {plan_name}")
                        user.current_plan = plan_name
                        db.add(user)
                
                db.commit()
                print(f"SUCCESS: Granted {minutes_grant} minutes for subscription renewal to user {user_id}")
            except Exception as e:
                print(f"Error processing grant logic: {e}")
        else:
            print("WARNING: Could not resolve user_id or minutes_grant from Invoice/Subscription/Lines.")
                # Don't raise 400 here to avoid retries if it's a logic error, but maybe log it well.
    
    return {"status": "success"}

@router.post("/cancel-subscription")
async def cancel_subscription(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Cancels the user's active subscription at the end of the billing period.
    """
    if not current_user.current_plan or current_user.current_plan in ["Pay As You Go", "topup"]:
        raise HTTPException(status_code=400, detail="No active recurring subscription to cancel.")

    # Find the active subscription for this user
    # We can look up via Stripe using the user's email or customer ID if we stored it.
    # Ideally, we should have stored stripe_subscription_id on the user or UserSubscription model.
    # Since we didn't explicitly store stripe_subscription_id on User yet, let's find it via UserSubscription or Stripe API.
    
    # Strategy: List subscriptions for the customer in Stripe
    # First, find the customer ID. We can check UserSubscription table for generic history or just search Stripe by email.
    
    try:
        print(f"DEBUG: Attempting to cancel subscription for email: {current_user.email}")
        customers = stripe.Customer.list(email=current_user.email, limit=1)
        print(f"DEBUG: Found {len(customers.data)} customers.")
        
        if not customers.data:
            print("DEBUG: No Stripe customer found.")
            raise HTTPException(status_code=404, detail="Stripe customer not found.")
        
        customer = customers.data[0]
        print(f"DEBUG: Checking subscriptions for customer {customer.id}")
        subscriptions = stripe.Subscription.list(customer=customer.id, status='active', limit=1)
        print(f"DEBUG: Found {len(subscriptions.data)} active subscriptions.")
        
        if not subscriptions.data:
             # Fallback: check checking for 'trialing' too just in case
             subscriptions = stripe.Subscription.list(customer=customer.id, status='trialing', limit=1)
             print(f"DEBUG: Found {len(subscriptions.data)} trialing subscriptions.")

        if not subscriptions.data:
             print("DEBUG: No active or trialing subscription found.")
             raise HTTPException(status_code=404, detail="No active Stripe subscription found.")
        
        sub = subscriptions.data[0]
        print(f"DEBUG: Cancelling subscription {sub.id}")
        
        # Cancel at period end
        stripe.Subscription.modify(sub.id, cancel_at_period_end=True)
        print("DEBUG: Cancellation successful.")
        
        # Update local user state
        current_user.cancel_at_period_end = True
        db.add(current_user)
        db.commit()
        
        return {"detail": "Subscription set to cancel at the end of the billing period."}

    except stripe.error.StripeError as e:
        print(f"Stripe Error: {e}")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print(f"Error cancelling subscription: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")
