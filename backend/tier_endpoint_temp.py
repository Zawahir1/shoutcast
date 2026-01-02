# Temporary file to insert into admin_routes.py after line 477

# Tier configuration mapping: tier name -> minutes per month
TIER_MINUTES_MAP = {
    "Bronze": 1500,     # 25 hours * 60
    "Silver": 6000,     # 100 hours * 60
    "Gold": 15000,      # 250 hours * 60
    "Platinum": 0,      # Custom
    "Pay As You Go": 0  # No default grant
}


@router.post("/users/{user_id}/assign-tier", status_code=status.HTTP_200_OK)
def assign_tier_to_user(
    user_id: str,
    payload: TierAssignmentRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Assign a subscription tier to a user and grant corresponding minutes."""
    # Fetch user
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Validate custom hours if provided
    if not payload.use_default_hours:
        if payload.custom_hours is None or payload.custom_hours <= 0:
            raise HTTPException(
                status_code=400,
                detail="custom_hours must be a positive number when use_default_hours is False"
            )
    
    # Calculate minutes to grant
    if payload.use_default_hours:
        minutes_to_grant = TIER_MINUTES_MAP.get(payload.tier, 0)
    else:
        minutes_to_grant = payload.custom_hours * 60
    
    # Update user's current_plan
    old_plan = user.current_plan
    user.current_plan = payload.tier
    db.add(user)
    db.flush()
    
    # Grant minutes if applicable
    minute_grant = None
    if minutes_to_grant > 0:
        minute_grant = MinuteGrant(
            user_id=user.id,
            minutes=minutes_to_grant,
            source=payload.grant_source,
            granted_by_user_id=admin.id,
        )
        db.add(minute_grant)
        db.flush()
    
    # Log admin action
    db.add(
        AdminAction(
            admin_user_id=admin.id,
            target_user_id=user.id,
            action_type="assign_tier",
            details={
                "old_tier": old_plan,
                "new_tier": payload.tier,
                "use_default_hours": payload.use_default_hours,
                "custom_hours": payload.custom_hours,
                "minutes_granted": minutes_to_grant,
                "minute_grant_id": minute_grant.id if minute_grant else None,
            },
        )
    )
    
    db.commit()
    
    return {
        "success": True,
        "message": f"Successfully assigned {payload.tier} tier to {user.email}",
        "tier": payload.tier,
        "minutes_granted": minutes_to_grant,
        "hours_granted": minutes_to_grant / 60,
        "voice_cloning_enabled": payload.tier in ["Silver", "Gold", "Platinum"],
    }
