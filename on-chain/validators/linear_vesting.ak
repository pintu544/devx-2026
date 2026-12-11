//// Standalone entry point for ContractsLibrary linear vesting.

use cardano/transaction.{OutputReference, Transaction, find_input}
use contracts_library/vesting/linear
use contracts_library/vesting/types.{
  Cancel, Claim, VestingDatum, VestingRedeemer,
}

validator linear_vesting {
  spend(
    datum: Option<VestingDatum>,
    redeemer: VestingRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(vesting_datum) = datum
    when redeemer is {
      Claim -> {
        expect Some(own_input) = find_input(self.inputs, own_ref)
        linear.validate_claim(vesting_datum, own_input.output, self)
      }
      Cancel -> linear.validate_cancel(vesting_datum, self)
    }
  }

  else(_) {
    fail
  }
}

test vesting_through_start() {
  and {
    linear.vested_quantity(11, 1000, 2000, 900) == 0,
    linear.vested_quantity(11, 1000, 2000, 1000) == 0,
  }
}

test vesting_rounds_down() {
  linear.vested_quantity(11, 1000, 2000, 1500) == 5
}

test vesting_from_end() {
  and {
    linear.vested_quantity(11, 1000, 2000, 2000) == 11,
    linear.vested_quantity(11, 1000, 2000, 2100) == 11,
  }
}
