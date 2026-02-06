use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

declare_id!("LuckyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX");

#[program]
pub mod lucky_money {
    use super::*;

    /// Create a new red packet for distribution
    pub fn create_packet(
        ctx: Context<CreatePacket>,
        packet_id: u64,
        recipients: Vec<Pubkey>,
        total_amount: u64,
        is_random_split: bool,
        expiry: i64,
    ) -> Result<()> {
        require!(recipients.len() > 0, LuckyMoneyError::NoRecipients);
        require!(recipients.len() <= 100, LuckyMoneyError::TooManyRecipients);
        require!(total_amount > 0, LuckyMoneyError::InvalidAmount);
        require!(expiry > Clock::get()?.unix_timestamp, LuckyMoneyError::InvalidExpiry);

        let packet = &mut ctx.accounts.packet;
        packet.creator = ctx.accounts.creator.key();
        packet.packet_id = packet_id;
        packet.total_amount = total_amount;
        packet.remaining_amount = total_amount;
        packet.is_random_split = is_random_split;
        packet.expiry = expiry;
        packet.claimed_count = 0;
        packet.recipient_count = recipients.len() as u8;
        packet.is_native = ctx.accounts.token_mint.is_none();
        packet.token_mint = ctx.accounts.token_mint
            .as_ref()
            .map(|m| m.key())
            .unwrap_or(Pubkey::default());
        packet.bump = ctx.bumps.packet;

        // Store recipients in a separate account (simplified: first 10)
        let recipients_account = &mut ctx.accounts.recipients_list;
        recipients_account.packet_id = packet_id;
        recipients_account.recipients = recipients.clone();
        recipients_account.claimed = vec![false; recipients.len()];

        // Transfer tokens to vault
        if let Some(creator_token) = &ctx.accounts.creator_token_account {
            let vault = ctx.accounts.vault_token_account.as_ref().unwrap();
            let token_program = &ctx.accounts.token_program;
            
            token::transfer(
                CpiContext::new(
                    token_program.to_account_info(),
                    Transfer {
                        from: creator_token.to_account_info(),
                        to: vault.to_account_info(),
                        authority: ctx.accounts.creator.to_account_info(),
                    },
                ),
                total_amount,
            )?;
        } else {
            // Native SOL transfer
            let ix = anchor_lang::solana_program::system_instruction::transfer(
                &ctx.accounts.creator.key(),
                &ctx.accounts.vault.key(),
                total_amount,
            );
            anchor_lang::solana_program::program::invoke(
                &ix,
                &[
                    ctx.accounts.creator.to_account_info(),
                    ctx.accounts.vault.to_account_info(),
                ],
            )?;
        }

        emit!(PacketCreated {
            packet_id,
            creator: ctx.accounts.creator.key(),
            total_amount,
            recipient_count: recipients.len() as u8,
            is_random_split,
            expiry,
        });

        Ok(())
    }

    /// Claim tokens from a packet
    pub fn claim(ctx: Context<ClaimPacket>) -> Result<()> {
        let packet = &mut ctx.accounts.packet;
        let recipients_list = &mut ctx.accounts.recipients_list;
        let claimer = ctx.accounts.claimer.key();

        require!(packet.remaining_amount > 0, LuckyMoneyError::NoFundsRemaining);

        // Find claimer in recipients list
        let recipient_idx = recipients_list.recipients
            .iter()
            .position(|r| *r == claimer)
            .ok_or(LuckyMoneyError::NotRecipient)?;

        require!(!recipients_list.claimed[recipient_idx], LuckyMoneyError::AlreadyClaimed);

        recipients_list.claimed[recipient_idx] = true;
        packet.claimed_count += 1;

        let remaining_recipients = packet.recipient_count as u64 - packet.claimed_count as u64 + 1;
        
        let claim_amount = if packet.is_random_split {
            if remaining_recipients == 1 {
                packet.remaining_amount
            } else {
                // Pseudo-random amount
                let clock = Clock::get()?;
                let max_amount = (packet.remaining_amount * 2) / remaining_recipients;
                let random_seed = clock.unix_timestamp as u64 
                    ^ claimer.to_bytes()[0] as u64 
                    ^ packet.claimed_count as u64;
                let amount = (random_seed % max_amount).max(1);
                amount.min(packet.remaining_amount)
            }
        } else {
            // Equal split
            if remaining_recipients == 1 {
                packet.remaining_amount
            } else {
                packet.total_amount / packet.recipient_count as u64
            }
        };

        packet.remaining_amount = packet.remaining_amount.saturating_sub(claim_amount);

        // Transfer tokens
        if packet.is_native {
            **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= claim_amount;
            **ctx.accounts.claimer.to_account_info().try_borrow_mut_lamports()? += claim_amount;
        } else {
            let seeds = &[
                b"packet",
                &packet.packet_id.to_le_bytes(),
                &[packet.bump],
            ];
            let signer = &[&seeds[..]];

            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.vault_token_account.as_ref().unwrap().to_account_info(),
                        to: ctx.accounts.claimer_token_account.as_ref().unwrap().to_account_info(),
                        authority: packet.to_account_info(),
                    },
                    signer,
                ),
                claim_amount,
            )?;
        }

        emit!(PacketClaimed {
            packet_id: packet.packet_id,
            claimer,
            amount: claim_amount,
        });

        Ok(())
    }

    /// Refund unclaimed tokens after expiry
    pub fn refund(ctx: Context<RefundPacket>) -> Result<()> {
        let packet = &mut ctx.accounts.packet;
        
        require!(
            Clock::get()?.unix_timestamp >= packet.expiry,
            LuckyMoneyError::NotExpired
        );
        require!(packet.remaining_amount > 0, LuckyMoneyError::NoFundsRemaining);

        let refund_amount = packet.remaining_amount;
        packet.remaining_amount = 0;

        if packet.is_native {
            **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= refund_amount;
            **ctx.accounts.creator.to_account_info().try_borrow_mut_lamports()? += refund_amount;
        } else {
            let seeds = &[
                b"packet",
                &packet.packet_id.to_le_bytes(),
                &[packet.bump],
            ];
            let signer = &[&seeds[..]];

            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.vault_token_account.as_ref().unwrap().to_account_info(),
                        to: ctx.accounts.creator_token_account.as_ref().unwrap().to_account_info(),
                        authority: packet.to_account_info(),
                    },
                    signer,
                ),
                refund_amount,
            )?;
        }

        emit!(PacketRefunded {
            packet_id: packet.packet_id,
            creator: ctx.accounts.creator.key(),
            amount: refund_amount,
        });

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(packet_id: u64, recipients: Vec<Pubkey>)]
pub struct CreatePacket<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    #[account(
        init,
        payer = creator,
        space = 8 + Packet::INIT_SPACE,
        seeds = [b"packet", &packet_id.to_le_bytes()],
        bump,
    )]
    pub packet: Account<'info, Packet>,

    #[account(
        init,
        payer = creator,
        space = 8 + 8 + 4 + (recipients.len() * 32) + 4 + recipients.len(),
        seeds = [b"recipients", &packet_id.to_le_bytes()],
        bump,
    )]
    pub recipients_list: Account<'info, RecipientsList>,

    /// CHECK: Vault for native SOL
    #[account(
        mut,
        seeds = [b"vault", &packet_id.to_le_bytes()],
        bump,
    )]
    pub vault: UncheckedAccount<'info>,

    /// Optional: Token mint for SPL tokens
    pub token_mint: Option<Account<'info, anchor_spl::token::Mint>>,

    /// Optional: Creator's token account
    #[account(mut)]
    pub creator_token_account: Option<Account<'info, TokenAccount>>,

    /// Optional: Vault token account
    #[account(mut)]
    pub vault_token_account: Option<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimPacket<'info> {
    #[account(mut)]
    pub claimer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"packet", &packet.packet_id.to_le_bytes()],
        bump = packet.bump,
        constraint = packet.creator != Pubkey::default(),
    )]
    pub packet: Account<'info, Packet>,

    #[account(
        mut,
        seeds = [b"recipients", &packet.packet_id.to_le_bytes()],
        bump,
    )]
    pub recipients_list: Account<'info, RecipientsList>,

    /// CHECK: Vault for native SOL
    #[account(
        mut,
        seeds = [b"vault", &packet.packet_id.to_le_bytes()],
        bump,
    )]
    pub vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub claimer_token_account: Option<Account<'info, TokenAccount>>,

    #[account(mut)]
    pub vault_token_account: Option<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RefundPacket<'info> {
    #[account(
        mut,
        constraint = creator.key() == packet.creator @ LuckyMoneyError::NotCreator,
    )]
    pub creator: Signer<'info>,

    #[account(
        mut,
        seeds = [b"packet", &packet.packet_id.to_le_bytes()],
        bump = packet.bump,
    )]
    pub packet: Account<'info, Packet>,

    /// CHECK: Vault for native SOL
    #[account(
        mut,
        seeds = [b"vault", &packet.packet_id.to_le_bytes()],
        bump,
    )]
    pub vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub creator_token_account: Option<Account<'info, TokenAccount>>,

    #[account(mut)]
    pub vault_token_account: Option<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct Packet {
    pub creator: Pubkey,
    pub packet_id: u64,
    pub total_amount: u64,
    pub remaining_amount: u64,
    pub is_random_split: bool,
    pub expiry: i64,
    pub claimed_count: u8,
    pub recipient_count: u8,
    pub is_native: bool,
    pub token_mint: Pubkey,
    pub bump: u8,
}

#[account]
pub struct RecipientsList {
    pub packet_id: u64,
    pub recipients: Vec<Pubkey>,
    pub claimed: Vec<bool>,
}

#[event]
pub struct PacketCreated {
    pub packet_id: u64,
    pub creator: Pubkey,
    pub total_amount: u64,
    pub recipient_count: u8,
    pub is_random_split: bool,
    pub expiry: i64,
}

#[event]
pub struct PacketClaimed {
    pub packet_id: u64,
    pub claimer: Pubkey,
    pub amount: u64,
}

#[event]
pub struct PacketRefunded {
    pub packet_id: u64,
    pub creator: Pubkey,
    pub amount: u64,
}

#[error_code]
pub enum LuckyMoneyError {
    #[msg("No recipients provided")]
    NoRecipients,
    #[msg("Too many recipients (max 100)")]
    TooManyRecipients,
    #[msg("Invalid amount")]
    InvalidAmount,
    #[msg("Expiry must be in the future")]
    InvalidExpiry,
    #[msg("Not a recipient")]
    NotRecipient,
    #[msg("Already claimed")]
    AlreadyClaimed,
    #[msg("No funds remaining")]
    NoFundsRemaining,
    #[msg("Not the creator")]
    NotCreator,
    #[msg("Packet not expired yet")]
    NotExpired,
}
