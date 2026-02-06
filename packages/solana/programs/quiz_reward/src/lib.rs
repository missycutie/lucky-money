use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

declare_id!("QuizXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX");

/// Cooldown between attempts (30 seconds)
const ATTEMPT_COOLDOWN: i64 = 30;

#[program]
pub mod quiz_reward {
    use super::*;

    /// Create a new quiz with rewards
    pub fn create_quiz(
        ctx: Context<CreateQuiz>,
        quiz_id: u64,
        answer_hash: [u8; 32],
        reward_per_winner: u64,
        max_winners: u8,
        expiry: i64,
    ) -> Result<()> {
        require!(answer_hash != [0u8; 32], QuizError::InvalidAnswerHash);
        require!(max_winners > 0, QuizError::InvalidMaxWinners);
        require!(reward_per_winner > 0, QuizError::InvalidReward);
        require!(expiry > Clock::get()?.unix_timestamp, QuizError::InvalidExpiry);

        let total_required = reward_per_winner * max_winners as u64;

        let quiz = &mut ctx.accounts.quiz;
        quiz.creator = ctx.accounts.creator.key();
        quiz.quiz_id = quiz_id;
        quiz.answer_hash = answer_hash;
        quiz.reward_per_winner = reward_per_winner;
        quiz.max_winners = max_winners;
        quiz.winners_count = 0;
        quiz.remaining_rewards = total_required;
        quiz.expiry = expiry;
        quiz.is_native = ctx.accounts.token_mint.is_none();
        quiz.token_mint = ctx.accounts.token_mint
            .as_ref()
            .map(|m| m.key())
            .unwrap_or(Pubkey::default());
        quiz.bump = ctx.bumps.quiz;

        // Transfer tokens to vault
        if let Some(creator_token) = &ctx.accounts.creator_token_account {
            let vault = ctx.accounts.vault_token_account.as_ref().unwrap();
            
            token::transfer(
                CpiContext::new(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: creator_token.to_account_info(),
                        to: vault.to_account_info(),
                        authority: ctx.accounts.creator.to_account_info(),
                    },
                ),
                total_required,
            )?;
        } else {
            // Native SOL transfer
            let ix = anchor_lang::solana_program::system_instruction::transfer(
                &ctx.accounts.creator.key(),
                &ctx.accounts.vault.key(),
                total_required,
            );
            anchor_lang::solana_program::program::invoke(
                &ix,
                &[
                    ctx.accounts.creator.to_account_info(),
                    ctx.accounts.vault.to_account_info(),
                ],
            )?;
        }

        emit!(QuizCreated {
            quiz_id,
            creator: ctx.accounts.creator.key(),
            reward_per_winner,
            max_winners,
            expiry,
        });

        Ok(())
    }

    /// Submit answer and claim reward if correct
    pub fn claim_reward(
        ctx: Context<ClaimReward>,
        submitted_hash: [u8; 32],
    ) -> Result<()> {
        let quiz = &mut ctx.accounts.quiz;
        let user_state = &mut ctx.accounts.user_state;
        let clock = Clock::get()?;

        require!(clock.unix_timestamp < quiz.expiry, QuizError::QuizExpired);
        require!(quiz.winners_count < quiz.max_winners, QuizError::MaxWinnersReached);
        require!(quiz.remaining_rewards >= quiz.reward_per_winner, QuizError::NoRewardsRemaining);
        require!(!user_state.has_won, QuizError::AlreadyWon);

        // Rate limiting
        require!(
            clock.unix_timestamp >= user_state.last_attempt + ATTEMPT_COOLDOWN,
            QuizError::TooManyAttempts
        );
        user_state.last_attempt = clock.unix_timestamp;

        // Verify answer
        require!(submitted_hash == quiz.answer_hash, QuizError::IncorrectAnswer);

        // Mark as winner
        user_state.has_won = true;
        quiz.winners_count += 1;
        quiz.remaining_rewards -= quiz.reward_per_winner;

        // Transfer reward
        let reward = quiz.reward_per_winner;
        
        if quiz.is_native {
            **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= reward;
            **ctx.accounts.claimer.to_account_info().try_borrow_mut_lamports()? += reward;
        } else {
            let seeds = &[
                b"quiz",
                &quiz.quiz_id.to_le_bytes(),
                &[quiz.bump],
            ];
            let signer = &[&seeds[..]];

            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.vault_token_account.as_ref().unwrap().to_account_info(),
                        to: ctx.accounts.claimer_token_account.as_ref().unwrap().to_account_info(),
                        authority: quiz.to_account_info(),
                    },
                    signer,
                ),
                reward,
            )?;
        }

        emit!(RewardClaimed {
            quiz_id: quiz.quiz_id,
            winner: ctx.accounts.claimer.key(),
            amount: reward,
        });

        Ok(())
    }

    /// Refund unclaimed rewards after expiry
    pub fn refund(ctx: Context<RefundQuiz>) -> Result<()> {
        let quiz = &mut ctx.accounts.quiz;
        let clock = Clock::get()?;

        require!(clock.unix_timestamp >= quiz.expiry, QuizError::NotExpired);
        require!(quiz.remaining_rewards > 0, QuizError::NoRewardsRemaining);

        let refund_amount = quiz.remaining_rewards;
        quiz.remaining_rewards = 0;

        if quiz.is_native {
            **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= refund_amount;
            **ctx.accounts.creator.to_account_info().try_borrow_mut_lamports()? += refund_amount;
        } else {
            let seeds = &[
                b"quiz",
                &quiz.quiz_id.to_le_bytes(),
                &[quiz.bump],
            ];
            let signer = &[&seeds[..]];

            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.vault_token_account.as_ref().unwrap().to_account_info(),
                        to: ctx.accounts.creator_token_account.as_ref().unwrap().to_account_info(),
                        authority: quiz.to_account_info(),
                    },
                    signer,
                ),
                refund_amount,
            )?;
        }

        emit!(QuizRefunded {
            quiz_id: quiz.quiz_id,
            creator: ctx.accounts.creator.key(),
            amount: refund_amount,
        });

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(quiz_id: u64)]
pub struct CreateQuiz<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    #[account(
        init,
        payer = creator,
        space = 8 + Quiz::INIT_SPACE,
        seeds = [b"quiz", &quiz_id.to_le_bytes()],
        bump,
    )]
    pub quiz: Account<'info, Quiz>,

    /// CHECK: Vault for native SOL
    #[account(
        mut,
        seeds = [b"quiz_vault", &quiz_id.to_le_bytes()],
        bump,
    )]
    pub vault: UncheckedAccount<'info>,

    pub token_mint: Option<Account<'info, anchor_spl::token::Mint>>,

    #[account(mut)]
    pub creator_token_account: Option<Account<'info, TokenAccount>>,

    #[account(mut)]
    pub vault_token_account: Option<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimReward<'info> {
    #[account(mut)]
    pub claimer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"quiz", &quiz.quiz_id.to_le_bytes()],
        bump = quiz.bump,
    )]
    pub quiz: Account<'info, Quiz>,

    #[account(
        init_if_needed,
        payer = claimer,
        space = 8 + UserQuizState::INIT_SPACE,
        seeds = [b"user_state", quiz.key().as_ref(), claimer.key().as_ref()],
        bump,
    )]
    pub user_state: Account<'info, UserQuizState>,

    /// CHECK: Vault for native SOL
    #[account(
        mut,
        seeds = [b"quiz_vault", &quiz.quiz_id.to_le_bytes()],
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
pub struct RefundQuiz<'info> {
    #[account(
        mut,
        constraint = creator.key() == quiz.creator @ QuizError::NotCreator,
    )]
    pub creator: Signer<'info>,

    #[account(
        mut,
        seeds = [b"quiz", &quiz.quiz_id.to_le_bytes()],
        bump = quiz.bump,
    )]
    pub quiz: Account<'info, Quiz>,

    /// CHECK: Vault for native SOL
    #[account(
        mut,
        seeds = [b"quiz_vault", &quiz.quiz_id.to_le_bytes()],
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
pub struct Quiz {
    pub creator: Pubkey,
    pub quiz_id: u64,
    pub answer_hash: [u8; 32],
    pub reward_per_winner: u64,
    pub max_winners: u8,
    pub winners_count: u8,
    pub remaining_rewards: u64,
    pub expiry: i64,
    pub is_native: bool,
    pub token_mint: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct UserQuizState {
    pub has_won: bool,
    pub last_attempt: i64,
}

#[event]
pub struct QuizCreated {
    pub quiz_id: u64,
    pub creator: Pubkey,
    pub reward_per_winner: u64,
    pub max_winners: u8,
    pub expiry: i64,
}

#[event]
pub struct RewardClaimed {
    pub quiz_id: u64,
    pub winner: Pubkey,
    pub amount: u64,
}

#[event]
pub struct QuizRefunded {
    pub quiz_id: u64,
    pub creator: Pubkey,
    pub amount: u64,
}

#[error_code]
pub enum QuizError {
    #[msg("Invalid answer hash")]
    InvalidAnswerHash,
    #[msg("Max winners must be > 0")]
    InvalidMaxWinners,
    #[msg("Reward must be > 0")]
    InvalidReward,
    #[msg("Expiry must be in the future")]
    InvalidExpiry,
    #[msg("Quiz has expired")]
    QuizExpired,
    #[msg("Maximum winners reached")]
    MaxWinnersReached,
    #[msg("No rewards remaining")]
    NoRewardsRemaining,
    #[msg("Already won this quiz")]
    AlreadyWon,
    #[msg("Please wait before trying again")]
    TooManyAttempts,
    #[msg("Incorrect answer")]
    IncorrectAnswer,
    #[msg("Not the creator")]
    NotCreator,
    #[msg("Quiz not expired yet")]
    NotExpired,
}
